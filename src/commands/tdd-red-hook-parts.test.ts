/**
 * In a lot's own worktree a `tdd red` first runs the `check` step and the rules step of the package's declared hook
 * list: a step that fails, or edits the tree, stops the red before any test runs and before anything is recorded.
 * While no whole green proved the last implementer or fixer, a failing step that names more than the writer's own
 * files is shown and the red goes on.
 */
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { hookRecordsOf, indexTreeOf, runHookIn } from '../../test/gate-hook.ts'
import { RUN_TOKEN } from '../../test/lot-station-workspace.constants.ts'
import { withRunTokenIn } from '../../test/lot-station-workspace.ts'
import { eventOf } from '../../test/report-events.ts'
import { countRuns, countingStep, createCounter } from '../../test/scratch-checks.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { VITEST_FOLDER } from '../../test/scratch-vitest-package.constants.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	createLotVitestPackage,
	leftByRefusalOf,
	lotVerbIn,
	startTestWriter,
	stationRefusalLines,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { TDD_DEFINITION } from '../lib/command-map/definitions/tdd.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { computeStateTree, hashStateTree } from '../lib/gate-records/state-hash.ts'
import { shellQuote } from '../lib/shell-quote.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { GateStep } from '../lib/gate/gate-config.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-27T12:00:00.000Z')
const TEST_FILE = 'src/add.test.ts'
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const REORDERED_ADD =
	'export function add(left: number, right: number): number {\n\treturn right + left\n}\n'
const PART_LINE = 'the step found a broken thing'
const HELPER_WITH_EXPECT = [
	"import { expect } from 'vitest'",
	'export function stepOf(): number {',
	'\texpect(1).toBe(1)',
	'\treturn 1',
	'}',
	'',
].join('\n')

/** The step names whose runs a case counts, each with its own counter file. */
type Counters = Record<string, string>

/** A test file of one case on `add`, red on the stub; with `runs`, it appends a line there each time it is loaded. */
function addTestOf(params: { runs?: string; helper?: boolean }): string {
	const { runs, helper } = params
	return [
		...(runs ? ["import { appendFileSync } from 'node:fs'"] : []),
		"import { add } from './add.ts'",
		...(helper ? ["import { stepOf } from './steps.ts'"] : []),
		"import { expect, it } from 'vitest'",
		...(runs ? [`appendFileSync(${JSON.stringify(runs)}, 'run\\n')`] : []),
		`it('one plus two → three', () => { expect(add(1, 2)${helper ? ' + stepOf() - 1' : ''}).toBe(3) })`,
		'',
	].join('\n')
}

/** A step that only appends `word` to the counter: a `word` of `rules` makes it the rules step. */
function plainStep(params: { name: string; counter: string; word?: string }): GateStep {
	return {
		name: params.name,
		run: `echo ${params.word ?? 'run'} >> ${shellQuote(params.counter)}`,
	}
}

/** A step that prints a line and fails: a `word` of `rules` makes it the rules step. */
function failingStep(params: { name: string; word?: string }): GateStep {
	return {
		name: params.name,
		run: `echo '${PART_LINE}'; echo ${params.word ?? 'run'} > /dev/null; exit 1`,
	}
}

function countersOf(names: readonly string[]): Counters {
	return Object.fromEntries(names.map((name) => [name, createCounter()]))
}

function runsOf(counters: Counters): Record<string, number> {
	return Object.fromEntries(
		Object.entries(counters).map(([name, counter]) => [name, countRuns(counter)]),
	)
}

function red(params: { root: string; words?: string[] }) {
	return runTdd({ cwd: params.root, argv: ['red', ...(params.words ?? [])], now: () => NOW })
}

/** The `tdd-red` step ends of the lot, as `[exit, outcome]`. */
function redEndsOf(lot: StationLot): Array<[number | undefined, unknown]> {
	return readEvents({ file: lot.eventsFile })
		.events.filter((event) => event.kind === 'step.end' && event.step === 'tdd-red')
		.map((event) => [event.exit, event.outcome])
}

/** A lot's own worktree with the stub committed, `hook` as its hook list and the test file new. */
function lotAtRed(params: { hook: GateStep[]; files?: Record<string, string>; test?: string }): {
	root: string
	lot: StationLot
} {
	const made = createLotVitestPackage({
		files: { 'src/add.ts': STUB, ...params.files },
		dialecte: { gate: { hook: params.hook } },
	})
	writeFiles({ root: made.root, files: { [TEST_FILE]: params.test ?? addTestOf({}) } })
	return made
}

/** The list of a package: `check`, a guard, the rules step and a counting step. */
function wholeListOf(counters: Counters): GateStep[] {
	return [
		plainStep({ name: 'check', counter: counters.check }),
		plainStep({ name: 'guards', counter: counters.guards }),
		plainStep({ name: 'rules', counter: counters.rules, word: 'rules' }),
		countingStep({ counter: counters.tests, name: 'tests' }),
	]
}

/** A lot holding the whole list, red on the stub. */
function wholeListLot(): { root: string; counters: Counters } {
	const counters = countersOf(['check', 'guards', 'rules', 'tests'])
	const { root } = lotAtRed({ hook: wholeListOf(counters) })
	return { root, counters }
}

/** The lot fixture's package.json with `scripts` beside its hook list. */
function packageFileOf(params: { hook: GateStep[]; scripts: Record<string, string> }): string {
	const { hook, scripts } = params
	return `${JSON.stringify({
		name: 'demo',
		type: 'module',
		scripts,
		devDependencies: { vitest: '^4.1.8' },
		dialecte: { gate: { hook } },
	})}\n`
}

/** A lot whose CI check job runs `npm run check` beside a hook list with no step of that name. */
function ciCheckJobLot(): { root: string; counters: Counters } {
	const counters = countersOf(['guards', 'rules', 'ciCheck'])
	const hook = [
		plainStep({ name: 'guards', counter: counters.guards }),
		plainStep({ name: 'rules', counter: counters.rules, word: 'rules' }),
	]
	const { root } = lotAtRed({
		hook,
		files: {
			'package.json': packageFileOf({
				hook,
				scripts: { check: `echo run >> ${shellQuote(counters.ciCheck)}` },
			}),
			'.github/workflows/ci.yml':
				'jobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm run check\n',
		},
	})
	return { root, counters }
}

/** A lot whose list names its type and lint steps otherwise than `check`, beside the rules step. */
function otherNamesLot(): { root: string; counters: Counters } {
	const counters = countersOf(['types', 'lint', 'conventions'])
	const { root } = lotAtRed({
		hook: [
			plainStep({ name: 'types', counter: counters.types }),
			plainStep({ name: 'lint', counter: counters.lint }),
			plainStep({ name: 'conventions', counter: counters.conventions, word: 'rules' }),
		],
	})
	return { root, counters }
}

const STEPS_RUN = [
	{
		title: 'a whole red over a list of check, a guard, the rules and a counting step',
		make: wholeListLot,
		words: [],
		runs: { check: 1, guards: 0, rules: 1, tests: 0 },
	},
	{
		title: 'a red naming the test file over the same list',
		make: wholeListLot,
		words: [TEST_FILE],
		runs: { check: 1, guards: 0, rules: 1, tests: 0 },
	},
	{
		title: 'a step taken from the CI check job beside the list',
		make: ciCheckJobLot,
		words: [],
		runs: { guards: 0, rules: 1, ciCheck: 0 },
	},
	{
		title: 'a list holding types, lint and the rules step',
		make: otherNamesLot,
		words: [],
		runs: { types: 0, lint: 0, conventions: 1 },
	},
]

const FAILING_STEPS = [
	{ title: 'the check step fails', hook: [failingStep({ name: 'check' })], words: [] },
	{
		title: 'the rules step fails',
		hook: [failingStep({ name: 'rules', word: 'rules' })],
		words: [],
	},
	{
		title: 'the check step fails under --json',
		hook: [failingStep({ name: 'check' })],
		words: ['--json'],
	},
]

/** A lot with a counted hook list whose change holds no test file. */
async function noTestFileLot(hook: GateStep[]) {
	const { root } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { hook } },
	})
	const output = ['tdd red: no test file new or changed since the base']
	return { root, output }
}

/** A lot with a counted hook list whose new test file imports a helper calling vitest outside a test folder. */
async function misplacedHelperLot(hook: GateStep[]) {
	const { root } = lotAtRed({
		hook,
		files: { 'src/add.ts': STUB },
		test: addTestOf({ helper: true }),
	})
	writeFiles({ root, files: { 'src/steps.ts': HELPER_WITH_EXPECT } })
	const output = [
		'tdd red: refused before any run: 1 test code file(s) outside a test folder; nothing recorded',
		'refused  src/steps.ts  imports vitest: test code outside a test folder, which tdd counts as production; a red would hold it there and a later move would read as a rollback',
		'move each into a test folder (test/, tests/ or __tests__/) and update its imports, then run tdd red again; code the package ships with its tests sits in a narrow folder it declares production: "dialecte": { "tdd": { "production": ["<folder>"] } }',
	]
	return { root, output }
}

/** A lot with a counted hook list whose running test-writer changed production. */
async function writtenProductionLot(hook: GateStep[]) {
	const made = createLotVitestPackage({
		files: { 'src/add.ts': ADD },
		dialecte: { gate: { hook } },
	})
	await startTestWriter(made)
	writeFiles({
		root: made.root,
		files: { 'src/add.ts': REORDERED_ADD, [TEST_FILE]: addTestOf({}) },
	})
	const output = stationRefusalLines({ verb: 'tdd red', root: made.root, files: ['src/add.ts'] })
	return { root: made.root, output }
}

const REFUSED_AT_ADMISSION = [
	{ title: 'no test file changed', make: noTestFileLot },
	{ title: 'a test helper outside a test folder', make: misplacedHelperLot },
	{ title: 'production the running test-writer may not write', make: writtenProductionLot },
]

/** A lot whose package declares a full gate list and no hook list. */
function noHookListRoot(step: GateStep): string {
	const { root } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { full: [step] } },
	})
	writeFiles({ root, files: { [TEST_FILE]: addTestOf({}) } })
	return root
}

/** A repository of no lot declaring a hook list. */
function noLotRoot(step: GateStep): string {
	const root = createVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { hook: [step] } },
	})
	writeFiles({ root, files: { [TEST_FILE]: addTestOf({}) } })
	return root
}

/** A review throwaway of a lot declaring a hook list: a worktree named `<lot>-round-1`. */
function reviewThrowawayRoot(step: GateStep): string {
	const made = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { hook: [step] } },
	})
	const throwaway = join(
		temporaryFolder('dialecte-round-'),
		'.worktrees',
		`${made.lot.name}-round-1`,
	)
	git({ root: made.root, args: ['worktree', 'add', '-q', '-b', 'review/round-1', throwaway] })
	mkdirSync(join(throwaway, 'node_modules', '.bin'), { recursive: true })
	symlinkSync(VITEST_FOLDER, join(throwaway, 'node_modules', 'vitest'))
	symlinkSync(join('..', 'vitest', 'vitest.mjs'), join(throwaway, 'node_modules', '.bin', 'vitest'))
	writeFiles({ root: throwaway, files: { [TEST_FILE]: addTestOf({}) } })
	return throwaway
}

const NO_STEP_PLACES = [
	{ title: 'a package with no hook list', make: noHookListRoot },
	{ title: 'a worktree of no lot', make: noLotRoot },
	{ title: 'a review throwaway of the lot', make: reviewThrowawayRoot },
]

const ROUTE_LINE =
	'route: repair it in a test-writer station (test code, a type, a stub: an unused stub parameter takes a leading `_`), then run tdd red again'
const FORMAT_LINE =
	'format: if the format check is what fails, npm run format:fix -- <file>...   only the files you changed'
const FORMAT_SCRIPT: Record<string, string> = { 'format:fix': 'true' }
const OTHER_SCRIPT: Record<string, string> = { format: 'true' }

function headLineOf(step: string): string {
	return `tdd red: ${step} fails: nothing ran, nothing is recorded, the tests are not frozen`
}

/** The lines of a failed step as the hook prints them: its line, then its last lines. */
function stepFailureLinesOf(step: string): string[] {
	return [`FAIL  ${step}  exit 1`, `--- last lines of ${step} ---`, PART_LINE]
}

const REFUSAL_WORDINGS = [
	{
		title: 'the check step fails at a red, the package has no format:fix script',
		verb: 'red',
		step: failingStep({ name: 'check' }),
		scripts: OTHER_SCRIPT,
		added: [headLineOf('check'), ROUTE_LINE],
	},
	{
		title: 'the check step fails at a red, the package has format:fix',
		verb: 'red',
		step: failingStep({ name: 'check' }),
		scripts: FORMAT_SCRIPT,
		added: [headLineOf('check'), ROUTE_LINE, FORMAT_LINE],
	},
	{
		title: 'the check step fails at a green, the package has format:fix',
		verb: 'green',
		step: failingStep({ name: 'check' }),
		scripts: FORMAT_SCRIPT,
		added: [FORMAT_LINE],
	},
	{
		title: 'the check step fails at a green, the package has no format:fix script',
		verb: 'green',
		step: failingStep({ name: 'check' }),
		scripts: OTHER_SCRIPT,
		added: [],
	},
	{
		title: 'the rules step fails at a red, the package has format:fix',
		verb: 'red',
		step: failingStep({ name: 'rules', word: 'rules' }),
		scripts: FORMAT_SCRIPT,
		added: [headLineOf('rules'), ROUTE_LINE],
	},
	{
		title: 'the rules step fails at a green, the package has format:fix',
		verb: 'green',
		step: failingStep({ name: 'rules', word: 'rules' }),
		scripts: FORMAT_SCRIPT,
		added: [],
	},
]

/** A check step that fails while the test file says `unrepaired`. */
const MARKER_STEP: GateStep = {
	name: 'check',
	run: `if grep -q unrepaired ${TEST_FILE}; then echo '${PART_LINE}'; exit 1; fi`,
}
const UNREPAIRED_TEST = `// unrepaired\n${addTestOf({})}`

/** The cli's own linter, run on the scratch package's sources. */
const LINT_STEP: GateStep = {
	name: 'check',
	run: `${shellQuote(join(import.meta.dirname, '..', '..', 'node_modules', '.bin', 'oxlint'))} --deny-warnings src`,
}
const UNDERSCORED_STUB = STUB.replace(
	'left: number, right: number',
	'_left: number, _right: number',
)

/** A red to be refused, then the repair its route line asks for. */
type RouteCase = { root: string; repair: () => Promise<void> | void }

function unrepairedTestCase(): RouteCase {
	const { root } = lotAtRed({ hook: [MARKER_STEP], test: UNREPAIRED_TEST })
	return { root, repair: () => writeFiles({ root, files: { [TEST_FILE]: addTestOf({}) } }) }
}

/** The test-writer station ended before the red: the repair starts another one. */
async function endedStationCase(): Promise<RouteCase> {
	const { root, lot } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { hook: [MARKER_STEP] } },
	})
	const start = ['station', lot.name, 'start', 'test-writer', '--step', '1']
	await lotVerbIn({ root, argv: start, now: new Date() })
	writeFiles({ root, files: { [TEST_FILE]: UNREPAIRED_TEST } })
	const end = ['station', lot.name, 'end', 'test-writer', '--run', RUN_TOKEN]
	const argv = withRunTokenIn({ lotFolder: lot.lotFolder, words: end })
	await lotVerbIn({ root, argv, now: new Date() })
	async function repair(): Promise<void> {
		await lotVerbIn({ root, argv: start, now: new Date() })
		writeFiles({ root, files: { [TEST_FILE]: addTestOf({}) } })
	}
	return { root, repair }
}

function bareStubParameterCase(): RouteCase {
	const { root } = createLotVitestPackage({ dialecte: { gate: { hook: [LINT_STEP] } } })
	writeFiles({ root, files: { 'src/add.ts': STUB, [TEST_FILE]: addTestOf({}) } })
	return { root, repair: () => writeFiles({ root, files: { 'src/add.ts': UNDERSCORED_STUB } }) }
}

const ROUTES_FOLLOWED = [
	{ title: 'a test file repaired', make: unrepairedTestCase },
	{ title: 'a test file repaired after the test-writer station ended', make: endedStationCase },
	{
		title: 'a bare stub parameter under a real lint step, then with `_`',
		make: bareStubParameterCase,
	},
]

describe(
	'tdd red runs the lot’s checks before it freezes the tests',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(STEPS_RUN)(
			'$title → only the check step and the rules step run, once, and the red is recorded',
			async ({ make, words, runs }) => {
				const { root, counters } = make()

				const result = await red({ root, words })

				expect({
					exitCode: result.exitCode,
					runs: runsOf(counters),
					ledger: leftByRefusalOf(root).ledger,
				}).toEqual({ exitCode: 0, runs, ledger: true })
			},
		)

		it.each(FAILING_STEPS)(
			'$title → exit 1 with the step’s lines in plain text, no test run, no ledger, one tdd-red end with exit 1',
			async ({ hook, words }) => {
				const testRuns = createCounter()
				const { root, lot } = lotAtRed({ hook, test: addTestOf({ runs: testRuns }) })

				const result = await red({ root, words })

				expect({
					exitCode: result.exitCode,
					partLines: result.output.includes(PART_LINE),
					plainText: !result.output.startsWith('{'),
					testRuns: countRuns(testRuns),
					left: leftByRefusalOf(root),
					ends: redEndsOf(lot),
				}).toEqual({
					exitCode: 1,
					partLines: true,
					plainText: true,
					testRuns: 0,
					left: { ledger: false, steps: ['step.start', 'step.end'] },
					ends: [[1, undefined]],
				})
			},
		)

		it('passing steps at a red → no hook record is stored, and a commit hook after it runs its own steps', async () => {
			const counter = createCounter()
			const { root } = lotAtRed({ hook: [plainStep({ name: 'check', counter })] })

			const result = await red({ root })
			const runsAtRed = countRuns(counter)
			// read at the red's own tree: what a red would have stored is keyed on it
			git({ root, args: ['add', '-A'] })
			const records = hookRecordsOf({ root, tree: indexTreeOf({ root }) })
			// the hook refuses a case with no green: a named one proves it and runs no step
			writeFiles({ root, files: { 'src/add.ts': ADD } })
			await runTdd({ cwd: root, argv: ['green', TEST_FILE], now: () => NOW })
			git({ root, args: ['add', '-A'] })
			const hook = await runHookIn({ cwd: root })

			expect({
				redExit: result.exitCode,
				runsAtRed,
				records,
				hookExit: hook.exitCode,
				runsAfterHook: countRuns(counter),
			}).toEqual({ redExit: 0, runsAtRed: 1, records: [], hookExit: 0, runsAfterHook: 2 })
		})

		it.each(REFUSED_AT_ADMISSION)(
			'$title → the refusal of the admission alone, no step run',
			async ({ make }) => {
				const counter = createCounter()
				const { root, output } = await make([plainStep({ name: 'check', counter })])

				const result = await red({ root })

				expect({
					exitCode: result.exitCode,
					output: result.output.trimEnd().split('\n'),
					runs: countRuns(counter),
					ledger: existsSync(join(root, '.git', 'dialecte-tdd.json')),
				}).toEqual({ exitCode: 1, output, runs: 0, ledger: false })
			},
		)

		it('a hook list that does not validate → refused under the name tdd red with the gate’s own text', async () => {
			const invalid = { name: 'check', run: 'true', heavy: 'yes' } as unknown as GateStep
			const { root } = lotAtRed({ hook: [invalid] })

			const result = await red({ root })

			expect({
				exitCode: result.exitCode,
				output: result.output.trimEnd().split('\n'),
				ledger: leftByRefusalOf(root).ledger,
			}).toEqual({
				exitCode: 1,
				output: [
					'tdd red: the hook tier at the base branch tip (refs/heads/main): dialecte.gate.hook, step "check": "heavy" is true or false',
				],
				ledger: false,
			})
		})

		it('a hook tier read at a valid base tip, the lot’s own full list invalid → the steps run, the red is recorded', async () => {
			const counter = createCounter()
			const { root } = lotAtRed({ hook: [plainStep({ name: 'check', counter })] })
			const manifestFile = join(root, 'package.json')
			const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
			manifest.dialecte.gate.full = [{ name: 'x', run: 'true', heavy: 'yes' }]
			writeFileSync(manifestFile, `${JSON.stringify(manifest)}\n`)

			// a throw is caught so that it fails the assertion, with its text
			const result = await red({ root }).catch((error: unknown) => ({
				exitCode: undefined,
				output: String(error),
			}))

			expect({
				exitCode: result.exitCode,
				thrown: result.exitCode === undefined ? result.output : undefined,
				runs: countRuns(counter),
				ledger: leftByRefusalOf(root).ledger,
			}).toEqual({ exitCode: 0, thrown: undefined, runs: 1, ledger: true })
		})

		it.each(NO_STEP_PLACES)('$title → no step runs', async ({ make }) => {
			const counter = createCounter()
			const root = make(plainStep({ name: 'check', counter }))

			const result = await red({ root })

			expect({ exitCode: result.exitCode, runs: countRuns(counter) }).toEqual({
				exitCode: 0,
				runs: 0,
			})
		})

		it('a step that edits a file of the tree → exit 1 with the tree-moved line, nothing recorded', async () => {
			const { root, lot } = lotAtRed({
				hook: [{ name: 'check', run: "printf '\\n' >> src/add.ts" }],
			})

			const result = await red({ root })

			expect({
				exitCode: result.exitCode,
				moved:
					/^the tree moved during the run: tdd red judged [0-9a-f]+, the tree is [0-9a-f]+; nothing was recorded; run it again$/m.test(
						result.output,
					),
				ledger: leftByRefusalOf(root).ledger,
				ends: redEndsOf(lot),
			}).toEqual({ exitCode: 1, moved: true, ledger: false, ends: [[undefined, 'tree moved']] })
		})

		it.each(REFUSAL_WORDINGS)(
			'$title → the step’s lines, then exactly the lines that name the way out',
			async ({ verb, step, scripts, added }) => {
				const hook = [step]
				const { root } = lotAtRed({
					hook,
					files: { 'package.json': packageFileOf({ hook, scripts }) },
				})

				const result = await runTdd({ cwd: root, argv: [verb], now: () => NOW })

				expect({
					exitCode: result.exitCode,
					output: result.output.trimEnd().split('\n'),
				}).toEqual({ exitCode: 1, output: [...stepFailureLinesOf(step.name), ...added] })
			},
		)

		it.each(ROUTES_FOLLOWED)(
			'$title → the red refused with the route, then recorded once the route is followed',
			async ({ make }) => {
				const { root, repair } = await make()
				const refused = await red({ root })
				const ledgerAtRefusal = leftByRefusalOf(root).ledger
				await repair()

				const result = await red({ root })

				expect({
					refusedExit: refused.exitCode,
					route: refused.output.trimEnd().split('\n').includes(ROUTE_LINE),
					ledgerAtRefusal,
					exitCode: result.exitCode,
					ledger: leftByRefusalOf(root).ledger,
				}).toEqual({
					refusedExit: 1,
					route: true,
					ledgerAtRefusal: false,
					exitCode: 0,
					ledger: true,
				})
			},
		)
	},
)

/** The production file no station touched: a stub the lot's base holds. */
const OTHER_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TWICE_TEST_FILE = 'src/twice.test.ts'
const TWICE_TEST = [
	"import { twice } from './other.ts'",
	"import { expect, it } from 'vitest'",
	"it('twice two → four', () => { expect(twice(2)).toBe(4) })",
	'',
].join('\n')
const STUB_ADDED = `${STUB}export function negate(value: number): number {\n\tthrow new Error('not implemented: negate')\n}\n`

/** A line of a type error in `file`. */
function typeErrorIn(file: string): string {
	return `${file}(1,1): error TS2322: Type 'number' is not assignable to type 'string'.`
}

/** A line of a rules error in `file`. */
function rulesErrorIn(file: string): string {
	return `${file}:1:1  error  plan-tag  title carries a plan tag: say what the case checks`
}

/** A step that passes until its `output` file holds lines, then prints them and fails. */
function armedStep(params: { name: string; word?: string }): { step: GateStep; output: string } {
	const output = createCounter()
	const file = shellQuote(output)
	const run = `if [ -s ${file} ]; then cat ${file}; exit 1; fi; : ${params.word ?? 'run'}`
	return { step: { name: params.name, run }, output }
}

/** The last lines of a failed step that printed `lines`, under their heading. */
function failedBlockOf(params: { step: string; lines: string[] }): string {
	const { step, lines } = params
	return [`--- last lines of ${step} ---`, ...lines].join('\n')
}

function wentOnLineOf(step: string): string {
	return `! tdd red: ${step} fails and the red goes on: no whole tdd green proved the last implementer or fixer, its production may be unfinished; repair now what names a test file, it freezes with this red`
}

/** The commit the lot of `root` is measured from. */
function lotBaseOf(root: string): string {
	return git({ root, args: ['rev-parse', 'HEAD'] }).trim()
}

/** The `!` line of a red not checked because git lost the tree of the implementer's end. */
function treeGoneLineOf(params: { root: string; lot: StationLot }): string {
	const end = readEvents({ file: params.lot.eventsFile })
		.events.filter((event) => event.kind === 'station.end')
		.at(-1)
	const base = lotBaseOf(params.root).slice(0, 12)
	return `! tdd red: not checked: whether production changed after the last edit station ended: git no longer holds the tree of the end of run implementer-1 (${end?.at}) (lot base at that end: ${base}, now: ${base}); each red of this run records it; the end of the next edit station that changes a file closes it, and a red taken after that end is checked`
}

/** A station event of the implementer's run as the station verbs write it; its end records the tree it hands over. */
function recordImplementer(params: {
	root: string
	lot: StationLot
	kind: 'station.start' | 'station.end'
	fields?: Record<string, unknown>
}): void {
	const { root, lot, kind, fields } = params
	const stateTree = computeStateTree(root)
	const event = eventOf({
		id: `implementer-${kind}`,
		at: new Date().toISOString(),
		kind,
		lot: lot.name,
		run: 'implementer-1',
		station: 'implementer',
		step: 1,
		stateHash: hashStateTree(stateTree),
		stateTree,
		lotBase: lotBaseOf(root),
		...fields,
	})
	appendFileSync(lot.eventsFile, `${JSON.stringify(event)}\n`)
}

/** What the implementer did inside its run, and what its end says. */
type ImplementerRun = {
	writes?: boolean
	green?: 'whole' | 'named'
	end?: Record<string, unknown>
}

/**
 * A lot after its first red and its implementer's run: the check and rules steps pass until their output is written,
 * and a new test on the untouched `src/other.ts` waits for the next red.
 */
async function implementedLot(run: ImplementerRun) {
	const check = armedStep({ name: 'check' })
	const rules = armedStep({ name: 'rules', word: 'rules' })
	const { root, lot } = lotAtRed({
		hook: [check.step, rules.step],
		files: { 'src/other.ts': OTHER_STUB },
	})
	const first = await red({ root })
	recordImplementer({ root, lot, kind: 'station.start' })
	if (run.writes) writeFiles({ root, files: { 'src/add.ts': ADD } })
	const words = run.green === 'named' ? [TEST_FILE] : []
	const green = run.green
		? await runTdd({ cwd: root, argv: ['green', ...words], now: () => NOW })
		: undefined
	recordImplementer({ root, lot, kind: 'station.end', fields: run.end })
	expect([first.exitCode, green?.exitCode ?? 0]).toEqual([0, 0])
	writeFiles({ root, files: { [TWICE_TEST_FILE]: TWICE_TEST } })
	return { root, lot, check, rules }
}

/** The lines of `output` that open with `!`. */
function markedLinesOf(output: string): string[] {
	return output.split('\n').filter((line) => line.startsWith('!'))
}

/** True when the ledger's last entry is a red of the new test. */
function recordsTwice(root: string): boolean {
	const ledger = join(root, '.git', 'dialecte-tdd.json')
	return existsSync(ledger) && readFileSync(ledger, 'utf8').includes('twice two → four')
}

const OTHER_ERROR = typeErrorIn('src/other.ts')

const UNPROVED_RUNS: Array<{ title: string; run: ImplementerRun }> = [
	{ title: 'the implementer ended back', run: { end: { verdict: 'back' } } },
	{ title: 'the implementer ended at its limit', run: { end: { verdict: 'limit' } } },
	{ title: 'the implementer ended failed', run: { end: { verdict: 'failed' } } },
	{ title: 'the implementer exited 1', run: { end: { exit: 1 } } },
	{ title: 'the implementer ended with no verdict and no whole green', run: {} },
	{
		title: 'the implementer ended with no verdict and a named green alone',
		run: { writes: true, green: 'named' },
	},
]

type AfterEnd = {
	title: string
	/** The files written after the implementer's end. */
	files?: Record<string, string>
	lines: string[]
}

const PROVED_NAMES: AfterEnd[] = [{ title: 'an untouched production file', lines: [OTHER_ERROR] }]

const OWN_FILES_ALONE: AfterEnd[] = [
	{ title: 'a test file changed since the end', lines: [typeErrorIn(TWICE_TEST_FILE)] },
	{
		title: 'a stub file added since the end',
		files: { 'src/extra.ts': OTHER_STUB },
		lines: [typeErrorIn('src/extra.ts')],
	},
]

const MORE_THAN_OWN: AfterEnd[] = [
	{
		title: 'a test file and an untouched production file',
		lines: [typeErrorIn(TWICE_TEST_FILE), OTHER_ERROR],
	},
	{ title: 'no file', lines: [PART_LINE] },
	{
		title: 'a file the end already held, now with a stub added',
		files: { 'src/add.ts': STUB_ADDED },
		lines: [typeErrorIn('src/add.ts')],
	},
]

const REFUSING = [
	...PROVED_NAMES.map((each) => ({
		...each,
		title: `proved by a whole green, ${each.title} named`,
		run: { writes: true, green: 'whole' } as ImplementerRun,
	})),
	...OWN_FILES_ALONE.map((each) => ({
		...each,
		title: `not proved, ${each.title} named alone`,
		run: {} as ImplementerRun,
	})),
]

/** Each line that names the way out of a refused red of these two steps. */
const WAY_OUT_LINES = [headLineOf('check'), headLineOf('rules'), ROUTE_LINE]

const TWO_STEPS = [
	{
		title: 'the rules step fails on a test file alone',
		rulesLines: [
			rulesErrorIn(TWICE_TEST_FILE),
			'src/other.ts:1:1  warning  abbreviation  `a`: write a word that says what it holds',
		],
		expected: {
			exitCode: 1,
			blocks: true,
			route: [headLineOf('rules'), ROUTE_LINE],
			marked: [],
			recorded: false,
		},
	},
	{
		title: 'the rules step fails on a test file and on production',
		rulesLines: [rulesErrorIn(TWICE_TEST_FILE), rulesErrorIn('src/other.ts')],
		expected: { exitCode: 0, blocks: true, route: [], marked: [true], recorded: true },
	},
]

/** What the `parts` note of `tdd` says of a red. */
const NOTE_FACTS = [
	{ fact: 'that a red runs the steps first', pattern: /\ba (whole )?(`tdd )?red\b/ },
	{ fact: 'the name the check step must hold', pattern: /named `?check`?/ },
	{ fact: 'that the rules step runs too', pattern: /rules step/ },
	{ fact: 'when the red goes on', pattern: /goes on/ },
]

describe(
	'tdd red while no whole green proved the last implementer or fixer',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(UNPROVED_RUNS)(
			'$title, the check step names an untouched production file → recorded under the ! line, the next whole green refused',
			async ({ run }) => {
				const { root, check } = await implementedLot(run)
				writeFileSync(check.output, `${OTHER_ERROR}\n`)

				const result = await red({ root })
				const recorded = recordsTwice(root)
				const green = await runTdd({ cwd: root, argv: ['green'], now: () => NOW })

				expect({
					exitCode: result.exitCode,
					block: result.output.includes(failedBlockOf({ step: 'check', lines: [OTHER_ERROR] })),
					marked: markedLinesOf(result.output),
					recorded,
					greenExit: green.exitCode,
				}).toEqual({
					exitCode: 0,
					block: true,
					marked: [wentOnLineOf('check')],
					recorded: true,
					greenExit: 1,
				})
			},
		)

		it('the red goes on under --json → no ! line', async () => {
			const { root, check } = await implementedLot({})
			writeFileSync(check.output, `${OTHER_ERROR}\n`)

			const result = await red({ root, words: ['--json'] })

			expect(() => JSON.parse(result.output)).not.toThrow()
			expect({
				exitCode: result.exitCode,
				marked: markedLinesOf(result.output),
				recorded: recordsTwice(root),
			}).toEqual({ exitCode: 0, marked: [], recorded: true })
		})

		it.each(REFUSING)(
			'$title → the red is refused with the route',
			async ({ run, files, lines }) => {
				const { root, check } = await implementedLot(run)
				writeFiles({ root, files: files ?? {} })
				writeFileSync(check.output, `${lines.join('\n')}\n`)

				const result = await red({ root })

				const wayOut = [failedBlockOf({ step: 'check', lines }), headLineOf('check'), ROUTE_LINE]
				expect({
					exitCode: result.exitCode,
					endsWithWayOut: result.output.trimEnd().endsWith(wayOut.join('\n')),
					marked: markedLinesOf(result.output),
					recorded: recordsTwice(root),
				}).toEqual({ exitCode: 1, endsWithWayOut: true, marked: [], recorded: false })
			},
		)

		it.each(MORE_THAN_OWN)(
			'not proved, the check step names $title → the lines shown under the ! line, the red recorded',
			async ({ files, lines }) => {
				const { root, check } = await implementedLot({})
				writeFiles({ root, files: files ?? {} })
				writeFileSync(check.output, `${lines.join('\n')}\n`)

				const result = await red({ root })

				expect({
					exitCode: result.exitCode,
					block: result.output.includes(failedBlockOf({ step: 'check', lines })),
					marked: markedLinesOf(result.output),
					recorded: recordsTwice(root),
				}).toEqual({ exitCode: 0, block: true, marked: [wentOnLineOf('check')], recorded: true })
			},
		)

		it('not proved, the end’s tree gone from git → the lines shown under the ! line, the red recorded', async () => {
			const { root, lot, check } = await implementedLot({ end: { stateTree: '0'.repeat(40) } })
			const lines = [typeErrorIn(TWICE_TEST_FILE)]
			writeFileSync(check.output, `${lines.join('\n')}\n`)

			const result = await red({ root })

			expect({
				exitCode: result.exitCode,
				block: result.output.includes(failedBlockOf({ step: 'check', lines })),
				marked: markedLinesOf(result.output).sort(),
				recorded: recordsTwice(root),
			}).toEqual({
				exitCode: 0,
				block: true,
				marked: [wentOnLineOf('check'), treeGoneLineOf({ root, lot })].sort(),
				recorded: true,
			})
		})

		it.each(TWO_STEPS)(
			'not proved, the check step names production and $title → each step runs, shows its lines and is judged on its own',
			async ({ rulesLines, expected }) => {
				const { root, check, rules } = await implementedLot({})
				writeFileSync(check.output, `${OTHER_ERROR}\n`)
				writeFileSync(rules.output, `${rulesLines.join('\n')}\n`)

				const result = await red({ root })

				const printed = result.output.split('\n')
				expect({
					exitCode: result.exitCode,
					blocks:
						result.output.includes(failedBlockOf({ step: 'check', lines: [OTHER_ERROR] })) &&
						result.output.includes(failedBlockOf({ step: 'rules', lines: rulesLines })),
					route: printed.filter((line) => WAY_OUT_LINES.includes(line)),
					marked: markedLinesOf(result.output).map(
						(line) => line.startsWith('! tdd red: ') && line.includes('fails and the red goes on'),
					),
					recorded: recordsTwice(root),
				}).toEqual(expected)
			},
		)

		it.each(NOTE_FACTS)('the parts note of tdd says $fact', ({ pattern }) => {
			const note = TDD_DEFINITION.entry.notes?.find((each) => each.startsWith('parts - '))

			expect(note).toMatch(pattern)
		})
	},
)
