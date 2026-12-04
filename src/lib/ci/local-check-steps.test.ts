import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
/**
 * The local steps of the repository's CI check job: read from `ci.yml` at the working files or at a tree, the cli
 * invocation rewritten as `dialecte`, a `BASE` expression making a step read the base, what a pull request skips
 * dropped, what the gate cannot run left to CI with a line; then merged into the gate's lists.
 */
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import {
	releaseCoversFull,
	resolveGateSteps,
	resolveHookSteps,
	needsBase,
	readsBase,
} from '../gate/gate-config.ts'
import { renderStepLine } from '../gate/step-line.ts'
import { readCiTemplate, renderCiFiles } from './ci-template.ts'
import { readCiCheckJob, readGateSource } from './local-check-steps.ts'

import { describe, expect, it } from 'vitest'

import type { GateStep } from '../gate/gate-config.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { CiFacts } from './ci-template.types.ts'
import type { CiCheckJob, CiCheckStep, GateSource } from './local-check-steps.types.ts'

const CI_PATH = '.github/workflows/ci.yml'
const CHECK_PATH = '.github/workflows/_check.yml'
const BASE_EXPRESSION =
	"${{ github.event_name == 'merge_group' && github.event.merge_group.base_sha || 'HEAD^1' }}"

const SOURCE_FACTS: CiFacts = {
	cli: 'source',
	typePerf: false,
	docs: false,
	playwright: false,
	testMode: false,
	skillsCheck: true,
}

/** The template's own workflow files for `facts`, as `ci sync` writes them. */
function templateFiles(facts: CiFacts): Record<string, string> {
	const rendered = renderCiFiles({ facts, template: readCiTemplate() })
	return {
		[CI_PATH]: rendered.get(CI_PATH) ?? '',
		[CHECK_PATH]: rendered.get(CHECK_PATH) ?? '',
	}
}

/** A `ci.yml` whose `check` job holds `steps` inline (YAML text, one list item per step, indented 6). */
function inlineCi(steps: string): string {
	return `name: ci\non: [pull_request]\njobs:\n  check:\n    runs-on: ubuntu-24.04\n    steps:\n${steps}\n`
}

/** A `ci.yml` whose `check` job calls the local `_check.yml`. */
const CALLING_CI = `name: ci\non: [pull_request]\njobs:\n  check:\n    uses: ./.github/workflows/_check.yml\n`

/** A called workflow with one `check` job holding `steps`. */
function calledCheck(steps: string): string {
	return `name: _check\non: [workflow_call]\njobs:\n  check:\n    runs-on: ubuntu-24.04\n    steps:\n${steps}\n`
}

/** A plain folder (no git) holding `files`. */
function folderWith(files: Record<string, string>): string {
	const root = temporaryFolder('dialecte-check-job-')
	writeFiles({ root, files })
	return root
}

/** The names of the steps and the lines of a job. */
function namesAndLines(job: CiCheckJob): { names: string[]; lines: readonly string[] } {
	return { names: job.steps.map((each) => each.name), lines: job.lines }
}

/** A line is `left to CI: <name> (<why>)`, a why present. */
function isLeftToCiLine(name: string): (line: string) => boolean {
	const prefix = `left to CI: ${name} (`
	return (line) => line.startsWith(prefix) && line.endsWith(')') && line.length > prefix.length + 1
}

/** The step names of a job, and whether each of its lines is `left to CI: <name> (<why>)`. */
function leftToCiOf(params: { job: CiCheckJob; name: string }): {
	names: string[]
	said: boolean[]
} {
	return {
		names: params.job.steps.map((each) => each.name),
		said: params.job.lines.map(isLeftToCiLine(params.name)),
	}
}

const CHECK_STEP: CiCheckStep = { name: 'check', run: 'npm run check' }
const BASE_RULES: CiCheckStep = {
	name: 'rules',
	run: 'node src/cli.ts rules --base "$BASE"',
	readsBase: true,
}
const SOURCE_TEMPLATE_STEPS: CiCheckStep[] = [
	CHECK_STEP,
	{
		name: 'changelog check',
		run: 'node src/cli.ts changelog check --base "$BASE"',
		readsBase: true,
	},
	BASE_RULES,
	{ name: 'skills:check', run: 'npm run skills:check' },
	{ name: 'ci check', run: 'node src/cli.ts ci check' },
]
const INSTALLED_TEMPLATE_STEPS: CiCheckStep[] = [
	CHECK_STEP,
	{
		name: 'changelog check',
		run: 'npx --no-install dialecte changelog check --base "$BASE"',
		readsBase: true,
	},
	{ name: 'rules', run: 'npx --no-install dialecte rules --base "$BASE"', readsBase: true },
	{ name: 'skills:check', run: 'npm run skills:check' },
	{ name: 'ci check', run: 'npx --no-install dialecte ci check' },
]

describe('readCiCheckJob: the job read and translated', () => {
	it.each<{ label: string; files: Record<string, string>; steps: CiCheckStep[] }>([
		{
			label:
				'the template check job (cli from sources) → its five local steps, node src/cli.ts kept as written, BASE read',
			files: templateFiles(SOURCE_FACTS),
			steps: SOURCE_TEMPLATE_STEPS,
		},
		{
			label: 'the template check job (installed cli) → npx --no-install dialecte kept as written',
			files: templateFiles({ ...SOURCE_FACTS, cli: 'installed' }),
			steps: INSTALLED_TEMPLATE_STEPS,
		},
		{
			label:
				'the steps inline in ci.yml → read as the called ones, node src/cli.ts rules --base kept as written, BASE read',
			files: {
				[CI_PATH]: inlineCi(
					'      - name: Check\n        run: npm run check\n      - name: Rules\n        env:\n          BASE: ' +
						BASE_EXPRESSION +
						'\n        run: node src/cli.ts rules --base "$BASE"',
				),
			},
			steps: [CHECK_STEP, BASE_RULES],
		},
		{
			label: 'a plain env value → kept as the step environment, the step reads no base',
			files: {
				[CI_PATH]: inlineCi(
					'      - name: Build\n        env:\n          NODE_ENV: test\n        run: npm run build',
				),
			},
			steps: [{ name: 'build', run: 'npm run build', environment: { NODE_ENV: 'test' } }],
		},
		{
			label: 'a called workflow with several jobs → every job, steps in order',
			files: {
				[CI_PATH]: CALLING_CI,
				[CHECK_PATH]:
					'name: _check\non: [workflow_call]\njobs:\n  first:\n    steps:\n      - name: A\n        run: npm run a\n  second:\n    steps:\n      - name: B\n        run: npm run b\n',
			},
			steps: [
				{ name: 'a', run: 'npm run a' },
				{ name: 'b', run: 'npm run b' },
			],
		},
	])('$label', ({ files, steps }) => {
		const root = folderWith(files)

		expect(readCiCheckJob({ root })).toEqual({ steps, lines: [] })
	})
})

describe('readCiCheckJob: what a pull request skips leaves no step and no line', () => {
	it.each<{ label: string; step: string; names: string[] }>([
		{
			label: 'a uses step (checkout, setup, cache)',
			step: '      - name: Checkout\n        uses: actions/checkout@v6\n        with:\n          fetch-depth: 2',
			names: [],
		},
		{
			label: "if github.event_name == 'merge_group' (queue only)",
			step: "      - name: Fetch\n        if: github.event_name == 'merge_group'\n        run: git fetch --depth=1 origin x",
			names: [],
		},
		{
			label: "if github.event_name == 'push' (not a pull request)",
			step: "      - name: Push only\n        if: github.event_name == 'push'\n        run: npm run pushed",
			names: [],
		},
		{
			label: "if github.event_name != 'merge_group' (true for a pull request) → kept",
			step: "      - name: Not queue\n        if: github.event_name != 'merge_group'\n        run: npm run kept",
			names: ['kept'],
		},
		{
			label: "if github.event_name == 'pull_request' → kept",
			step: "      - name: Pull request\n        if: github.event_name == 'pull_request'\n        run: npm run kept",
			names: ['kept'],
		},
	])('$label', ({ step, names }) => {
		const root = folderWith({ [CI_PATH]: inlineCi(step) })

		expect(namesAndLines(readCiCheckJob({ root }))).toEqual({ names, lines: [] })
	})

	it.each<{ label: string; jobIf: string; names: string[]; lines: number }>([
		{
			label: "a job-level if false for a pull request → the job's steps skipped, no line",
			jobIf: "if: github.event_name == 'merge_group'",
			names: [],
			lines: 0,
		},
		{
			label: 'a job-level if that evaluates true → its steps read',
			jobIf: "if: github.event_name != 'merge_group'",
			names: ['kept'],
			lines: 0,
		},
		{
			label: 'a job-level if of another expression → its step left to CI, a line naming it',
			jobIf: "if: contains(github.ref, 'release')",
			names: [],
			lines: 1,
		},
	])('$label', ({ jobIf, names, lines }) => {
		const root = folderWith({
			[CI_PATH]: `name: ci\non: [pull_request]\njobs:\n  check:\n    ${jobIf}\n    runs-on: ubuntu-24.04\n    steps:\n      - name: Kept\n        run: npm run kept\n`,
		})

		expect(leftToCiOf({ job: readCiCheckJob({ root }), name: 'Kept' })).toEqual({
			names,
			said: Array(lines).fill(true),
		})
	})
})

describe('readCiCheckJob: a job-level if on the job that calls the workflow, and on a called job', () => {
	it.each<{ label: string; files: Record<string, string>; names: string[]; lines: number }>([
		{
			label:
				'the check job of ci.yml that uses _check.yml, if false for a pull request → the called steps skipped, no line',
			files: {
				[CI_PATH]:
					"name: ci\non: [pull_request]\njobs:\n  check:\n    if: github.event_name == 'merge_group'\n    uses: ./.github/workflows/_check.yml\n",
				[CHECK_PATH]: calledCheck('      - name: Kept\n        run: npm run kept'),
			},
			names: [],
			lines: 0,
		},
		{
			label: 'a job of the called workflow with another if → its step left to CI, a line naming it',
			files: {
				[CI_PATH]: CALLING_CI,
				[CHECK_PATH]:
					"name: _check\non: [workflow_call]\njobs:\n  check:\n    if: contains(github.ref, 'release')\n    runs-on: ubuntu-24.04\n    steps:\n      - name: Kept\n        run: npm run kept\n",
			},
			names: [],
			lines: 1,
		},
	])('$label', ({ files, names, lines }) => {
		const root = folderWith(files)

		expect(leftToCiOf({ job: readCiCheckJob({ root }), name: 'Kept' })).toEqual({
			names,
			said: Array(lines).fill(true),
		})
	})
})

describe('readCiCheckJob: a step the gate cannot run is left to CI with a line', () => {
	it.each<{ label: string; step: string; name: string }>([
		{
			label: 'another if → no step, a line naming it',
			step: "      - name: On main\n        if: github.ref == 'refs/heads/main'\n        run: npm run main-only",
			name: 'On main',
		},
		{
			label: 'a multi-line run → no step, a line naming it',
			step: '      - name: Two commands\n        run: |\n          npm run one\n          npm run two',
			name: 'Two commands',
		},
		{
			label: 'a ${{ }} env value of a key other than BASE → no step, a line naming it',
			step: '      - name: Token\n        env:\n          TOKEN: ${{ secrets.TOKEN }}\n        run: npm run publish-dry',
			name: 'Token',
		},
	])('$label', ({ step, name }) => {
		const root = folderWith({
			[CI_PATH]: inlineCi(
				`      - name: Before\n        run: npm run before\n${step}\n      - name: After\n        run: npm run after`,
			),
		})

		expect(leftToCiOf({ job: readCiCheckJob({ root }), name })).toEqual({
			names: ['before', 'after'],
			said: [true],
		})
	})
})

describe('readCiCheckJob: a job of the called workflow that itself calls a workflow is left to CI', () => {
	it('a called job with uses: → no step, the line `left to CI: <job> (it calls <uses>)`, its sibling job kept', () => {
		const root = folderWith({
			[CI_PATH]: CALLING_CI,
			[CHECK_PATH]:
				'name: _check\non: [workflow_call]\njobs:\n  a:\n    uses: ./.github/workflows/_inner.yml\n  b:\n    runs-on: ubuntu-24.04\n    steps:\n      - name: Kept\n        run: npm run kept\n',
		})

		expect(namesAndLines(readCiCheckJob({ root }))).toEqual({
			names: ['kept'],
			lines: ['left to CI: a (it calls ./.github/workflows/_inner.yml)'],
		})
	})
})

describe('readCiCheckJob: a one-line run holding an expression is left to CI', () => {
	it('a run with ${{ }} → no step, the line `left to CI: <step> (its run holds an expression)`', () => {
		const root = folderWith({
			[CI_PATH]: inlineCi(
				'      - name: Before\n        run: npm run before\n      - name: Shard\n        run: npm test -- --shard=${{ matrix.shard }}/2\n      - name: After\n        run: npm run after',
			),
		})

		expect(namesAndLines(readCiCheckJob({ root }))).toEqual({
			names: ['before', 'after'],
			lines: ['left to CI: Shard (its run holds an expression)'],
		})
	})
})

describe('readCiCheckJob: no job, no file, unreadable YAML', () => {
	it.each<{ label: string; files: Record<string, string>; job: CiCheckJob }>([
		{ label: 'no ci.yml → no step, no line', files: {}, job: { steps: [], lines: [] } },
		{
			label: 'a ci.yml with no check job → no step, no line',
			files: {
				[CI_PATH]:
					'name: ci\non: [pull_request]\njobs:\n  build:\n    steps:\n      - run: npm run build\n',
			},
			job: { steps: [], lines: [] },
		},
		{
			label: 'a ci.yml that is no YAML → no step, the unreadable line naming it',
			files: { [CI_PATH]: 'jobs: [unclosed\n  check: {' },
			job: { steps: [], lines: [`CI check job unreadable: ${CI_PATH}`] },
		},
		{
			label: 'a called workflow that is no YAML → no step, the unreadable line naming that file',
			files: { [CI_PATH]: CALLING_CI, [CHECK_PATH]: 'jobs: [unclosed\n  check: {' },
			job: { steps: [], lines: [`CI check job unreadable: ${CHECK_PATH}`] },
		},
	])('$label', ({ files, job }) => {
		const root = folderWith(files)

		expect(readCiCheckJob({ root })).toEqual(job)
	})
})

/** The tree of HEAD in the repository `root`. */
function headTreeOf(root: string): string {
	return git({ root, args: ['rev-parse', 'HEAD^{tree}'] }).trim()
}

describe(
	'readCiCheckJob and readGateSource: at a tree as at the working files',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('a tree holding the template check job and working files that changed it → the tree is read, not the files', () => {
			const root = createScratchRepository(templateFiles(SOURCE_FACTS))
			const tree = headTreeOf(root)
			writeFiles({
				root,
				files: { [CHECK_PATH]: calledCheck('      - name: Only\n        run: npm run only') },
			})

			expect({
				atTree: readCiCheckJob({ root, tree }),
				atFiles: readCiCheckJob({ root }),
			}).toEqual({
				atTree: { steps: SOURCE_TEMPLATE_STEPS, lines: [] },
				atFiles: { steps: [{ name: 'only', run: 'npm run only' }], lines: [] },
			})
		})

		it('a tree with no ci.yml → no step; the unreadable line at a tree too', () => {
			const clean = createScratchRepository()
			const broken = createScratchRepository({ [CI_PATH]: 'jobs: [unclosed\n  check: {' })

			expect({
				none: readCiCheckJob({ root: clean, tree: headTreeOf(clean) }),
				unreadable: readCiCheckJob({ root: broken, tree: headTreeOf(broken) }),
			}).toEqual({
				none: { steps: [], lines: [] },
				unreadable: { steps: [], lines: [`CI check job unreadable: ${CI_PATH}`] },
			})
		})

		it('readGateSource at a tree and at the working files → the package.json and the check job of each', () => {
			const root = createScratchRepository({
				...templateFiles(SOURCE_FACTS),
				'package.json': '{"name":"demo","scripts":{"check":"true"}}\n',
			})
			const tree = headTreeOf(root)
			writeFiles({ root, files: { 'package.json': '{"name":"changed"}\n' } })

			expect({
				atTree: readGateSource({ root, tree }),
				atFiles: readGateSource({ root }),
			}).toEqual({
				atTree: {
					packageJson: { name: 'demo', scripts: { check: 'true' } },
					checkJob: { steps: SOURCE_TEMPLATE_STEPS, lines: [] },
				},
				atFiles: {
					packageJson: { name: 'changed' },
					checkJob: { steps: SOURCE_TEMPLATE_STEPS, lines: [] },
				},
			})
		})
	},
)

type GateConfig = NonNullable<PackageJson['dialecte']>['gate']

const FROM_CI = { fromCi: true } as const

/** A source: a package.json with `gate` and a check job holding `steps` (as `readCiCheckJob` returns them). */
function sourceOf(params: {
	gate?: GateConfig
	steps?: readonly CiCheckStep[]
	scripts?: Record<string, string>
}): GateSource {
	return {
		packageJson: {
			name: 'demo',
			scripts: params.scripts ?? { check: 'true', 'skills:check': 'true' },
			...(params.gate !== undefined && { dialecte: { gate: params.gate } }),
		},
		checkJob: { steps: params.steps ?? INSTALLED_TEMPLATE_STEPS, lines: [] },
	}
}

/** `name` and `run` of each step, with the marks the merge adds that the case names. */
function shapeOf(steps: readonly GateStep[]) {
	return steps.map((step) => ({
		name: step.name,
		run: step.run,
		fromCi: step.fromCi === true,
		readsBase: step.readsBase === true,
	}))
}

const LISTED_CHECK: GateStep = { name: 'check', run: 'npm run check' }
const LISTED_RULES: GateStep = { name: 'rules', run: 'node src/cli.ts rules', scoped: true }
const LISTED_SELF_RULES: GateStep = { name: 'rules', run: 'dialecte rules', scoped: true }
const DERIVED_CHANGELOG = {
	name: 'changelog check',
	run: 'npx --no-install dialecte changelog check --base "$BASE"',
	fromCi: true,
	readsBase: true,
}
const SOURCE_DERIVED_CHANGELOG = {
	...DERIVED_CHANGELOG,
	run: 'node src/cli.ts changelog check --base "$BASE"',
}
const DERIVED_SKILLS = {
	name: 'skills:check',
	run: 'npm run skills:check',
	fromCi: true,
	readsBase: false,
}
const DERIVED_CI = {
	name: 'ci check',
	run: 'npx --no-install dialecte ci check',
	fromCi: true,
	readsBase: false,
}
const SOURCE_DERIVED_CI = { ...DERIVED_CI, run: 'node src/cli.ts ci check' }
const DERIVED_RULES = {
	name: 'rules',
	run: 'npx --no-install dialecte rules --base "$BASE"',
	fromCi: true,
	readsBase: true,
}
const SOURCE_DERIVED_RULES = { ...DERIVED_RULES, run: 'node src/cli.ts rules --base "$BASE"' }

describe('resolveGateSteps: the derived steps merged after the listed ones', () => {
	it.each<{
		label: string
		gate: GateConfig
		steps?: readonly CiCheckStep[]
		mode: 'fast' | 'full'
		expected: unknown[]
	}>([
		{
			label: 'fast: a step no listed step runs is appended, marked fromCi, in workflow order',
			gate: { fast: [LISTED_CHECK] },
			mode: 'fast',
			expected: [
				{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false },
				DERIVED_CHANGELOG,
				DERIVED_RULES,
				DERIVED_SKILLS,
				DERIVED_CI,
			],
		},
		{
			label: 'full: the same steps after the listed ones',
			gate: { full: [LISTED_CHECK] },
			mode: 'full',
			expected: [
				{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false },
				DERIVED_CHANGELOG,
				DERIVED_RULES,
				DERIVED_SKILLS,
				DERIVED_CI,
			],
		},
		{
			label: 'the same npm run script listed → not added again',
			gate: { fast: [LISTED_CHECK, { name: 'skills', run: 'npm run skills:check' }] },
			mode: 'fast',
			expected: [
				{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false },
				{ name: 'skills', run: 'npm run skills:check', fromCi: false, readsBase: false },
				DERIVED_CHANGELOG,
				DERIVED_RULES,
				DERIVED_CI,
			],
		},
		{
			label:
				"the cli's own declared node src/cli.ts rules covers the derived dialecte rules --base",
			gate: { fast: [LISTED_CHECK, LISTED_RULES] },
			steps: SOURCE_TEMPLATE_STEPS,
			mode: 'fast',
			expected: [
				{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false },
				{ name: 'rules', run: 'node src/cli.ts rules', fromCi: false, readsBase: false },
				SOURCE_DERIVED_CHANGELOG,
				DERIVED_SKILLS,
				SOURCE_DERIVED_CI,
			],
		},
		{
			label: 'a listed dialecte changelog check covers the derived --base form',
			gate: { fast: [LISTED_CHECK, { name: 'changelog', run: 'dialecte changelog check' }] },
			steps: SOURCE_TEMPLATE_STEPS,
			mode: 'fast',
			expected: [
				{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false },
				{ name: 'changelog', run: 'dialecte changelog check', fromCi: false, readsBase: false },
				SOURCE_DERIVED_RULES,
				DERIVED_SKILLS,
				SOURCE_DERIVED_CI,
			],
		},
		{
			label: 'a listed npx --no-install dialecte ci check covers the derived ci check',
			gate: { fast: [LISTED_CHECK, { name: 'ci', run: 'npx --no-install dialecte ci check' }] },
			mode: 'fast',
			expected: [
				{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false },
				{ name: 'ci', run: 'npx --no-install dialecte ci check', fromCi: false, readsBase: false },
				DERIVED_CHANGELOG,
				DERIVED_RULES,
				DERIVED_SKILLS,
			],
		},
		{
			label: 'a name a listed step already uses → the derived step is suffixed (CI)',
			gate: { fast: [{ name: 'rules', run: 'npm run lint' }] },
			mode: 'fast',
			steps: [
				{ name: 'rules', run: 'npx --no-install dialecte rules --base "$BASE"', readsBase: true },
			],
			expected: [
				{ name: 'rules', run: 'npm run lint', fromCi: false, readsBase: false },
				{ ...DERIVED_RULES, name: 'rules (CI)' },
			],
		},
		{
			label:
				'a listed dialecte rules and the installed check job → both run, the derived rules named rules (CI)',
			gate: { fast: [LISTED_CHECK, LISTED_SELF_RULES] },
			mode: 'fast',
			expected: [
				{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false },
				{ name: 'rules', run: 'dialecte rules', fromCi: false, readsBase: false },
				DERIVED_CHANGELOG,
				{ ...DERIVED_RULES, name: 'rules (CI)' },
				DERIVED_SKILLS,
				DERIVED_CI,
			],
		},
		{
			label: 'no check job steps → the list is the listed one',
			gate: { fast: [LISTED_CHECK] },
			mode: 'fast',
			steps: [],
			expected: [{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false }],
		},
	])('$label', ({ gate, steps, mode, expected }) => {
		const source = sourceOf({ gate, steps })

		expect(shapeOf(resolveGateSteps({ source, mode }))).toEqual(expected)
	})

	it('a derived step carries the BASE read mark and no environment before a base is known; a fromCi mark written in package.json is dropped', () => {
		const source = sourceOf({
			gate: { fast: [{ ...LISTED_CHECK, ...FROM_CI, readsBase: true }] },
		})

		expect(
			resolveGateSteps({ source, mode: 'fast' }).map((step) => ({
				name: step.name,
				fromCi: step.fromCi,
				readsBase: step.readsBase,
				environment: step.environment,
			})),
		).toEqual([
			{ name: 'check', fromCi: undefined, readsBase: undefined, environment: undefined },
			{ name: 'changelog check', fromCi: true, readsBase: true, environment: undefined },
			{ name: 'rules', fromCi: true, readsBase: true, environment: undefined },
			{ name: 'skills:check', fromCi: true, readsBase: undefined, environment: undefined },
			{ name: 'ci check', fromCi: true, readsBase: undefined, environment: undefined },
		])
	})

	it('a derived step line ends with (from CI check)', () => {
		const line = renderStepLine({
			step: { name: 'ci check', run: 'dialecte ci check', ...FROM_CI },
			status: 'passed',
			exitCode: 0,
			counts: {},
			restored: [],
		})

		expect(line.endsWith('(from CI check)')).toBe(true)
	})
})

describe('resolveHookSteps: the derived steps merged into the hook list', () => {
	it.each<{ label: string; gate: GateConfig; expected: unknown[] }>([
		{
			label:
				'a declared hook list of check and rules (scl-like) → gains changelog check, rules (CI), skills:check, ci check',
			gate: { hook: [LISTED_CHECK, LISTED_SELF_RULES] },
			expected: [
				{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false },
				{ name: 'rules', run: 'dialecte rules', fromCi: false, readsBase: false },
				DERIVED_CHANGELOG,
				{ ...DERIVED_RULES, name: 'rules (CI)' },
				DERIVED_SKILLS,
				DERIVED_CI,
			],
		},
		{
			label:
				'no hook list (core-like): the hook is the full list, which gains the derived steps, rules (CI) included',
			gate: { full: [LISTED_CHECK, LISTED_SELF_RULES] },
			expected: [
				{ name: 'check', run: 'npm run check', fromCi: false, readsBase: false },
				{ name: 'rules', run: 'dialecte rules', fromCi: false, readsBase: false },
				DERIVED_CHANGELOG,
				{ ...DERIVED_RULES, name: 'rules (CI)' },
				DERIVED_SKILLS,
				DERIVED_CI,
			],
		},
	])('$label', ({ gate, expected }) => {
		const source = sourceOf({ gate })

		expect(shapeOf(resolveHookSteps({ source }))).toEqual(expected)
	})
})

describe('release stays the declared list and fromCi steps are not counted against it', () => {
	it.each<{ label: string; gate: GateConfig; release: string[]; covers: boolean }>([
		{
			label: 'a declared release → untouched',
			gate: { full: [LISTED_CHECK], release: [LISTED_CHECK] },
			release: ['check'],
			covers: true,
		},
		{
			label: 'no declared release → the full list without its fromCi steps',
			gate: { full: [LISTED_CHECK] },
			release: ['check'],
			covers: true,
		},
	])('$label', ({ gate, release, covers }) => {
		const source = sourceOf({ gate })

		expect({
			release: resolveGateSteps({ source, mode: 'release' }).map((step) => step.name),
			covers: releaseCoversFull({ source }),
		}).toEqual({ release, covers })
	})
})

describe('readsBase and needsBase: one predicate for scoped and base-reading steps', () => {
	it.each<{ label: string; step: GateStep; reads: boolean }>([
		{ label: 'a scoped step', step: { name: 'a', run: 'x', scoped: true }, reads: true },
		{ label: 'a BASE-reading step', step: { name: 'a', run: 'x', readsBase: true }, reads: true },
		{ label: 'a plain step', step: { name: 'a', run: 'x' }, reads: false },
		{
			label: 'a fromCi step that reads no base',
			step: { name: 'a', run: 'x', fromCi: true },
			reads: false,
		},
	])('$label', ({ step, reads }) => {
		expect({ one: readsBase(step), list: needsBase([{ name: 'p', run: 'y' }, step]) }).toEqual({
			one: reads,
			list: reads,
		})
	})
})
