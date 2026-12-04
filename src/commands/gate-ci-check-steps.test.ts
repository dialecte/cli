/**
 * `gate` with the repository's CI check job: each local step of `_check.yml` runs as a derived step (its line ends
 * `(from CI check)`), a step the gate cannot run is left to CI with a line, a step reading `BASE` gets the gate's
 * base commit, and a base that moved or a step added to the workflow runs the step again. These cases spawn
 * processes and use git, in scratch repositories.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { runHookIn } from '../../test/gate-hook.ts'
import { readRecordFile } from '../../test/gate-records.ts'
import { installFakeDialecte, putFakeNpxFirstOnPath } from '../../test/installed-cli-fixture.ts'
import { WIRED_DEFAULT_SCRIPTS } from '../../test/rule-gaps-unwired.constants.ts'
import { FEATURE_BRANCH } from '../../test/scoped-gate-package.constants.ts'
import {
	FAST_RECORD_FILE,
	SCRATCH_REPOSITORY_TIMEOUT,
} from '../../test/scratch-checks.constants.ts'
import { runGateIn } from '../../test/scratch-checks.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { hashGateCommand } from '../lib/gate-records/check-key.ts'
import { readModeCommandHashes } from '../lib/gate-records/mode-command-hashes.ts'
import { hashGateStep } from '../lib/gate-records/step-reuse.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { shellQuote } from '../lib/shell-quote.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GateRecord } from '../lib/gate-records/gate-records.types.ts'
import type { ModeCommandHashes } from '../lib/gate-records/mode-command-hashes.types.ts'
import type { GateStep } from '../lib/gate/gate-config.types.ts'
import type { PackageJson } from '../lib/package-json.types.ts'

const BASE_EXPRESSION =
	"${{ github.event_name == 'merge_group' && github.event.merge_group.base_sha || 'HEAD^1' }}"

const CALLING_CI =
	'name: ci\non: [pull_request]\njobs:\n  check:\n    uses: ./.github/workflows/_check.yml\n'

/** The step of `_check.yml` that runs the package script `script` (it appends what it saw to a file). */
function baseReadingStep(params: { name: string; script: string }): string {
	return `      - name: ${params.name}\n        env:\n          LABEL: plain\n          BASE: ${BASE_EXPRESSION}\n        run: npm run ${params.script}\n`
}

/** A `_check.yml` whose `check` job holds the checkout `uses` step, then `steps` (YAML list items, indented 6). */
function checkWorkflow(steps: string): string {
	return `name: _check\non:\n  workflow_call:\n\njobs:\n  check:\n    runs-on: ubuntu-24.04\n    steps:\n      - name: Checkout\n        uses: actions/checkout@v6\n${steps}`
}

/** The queue-only fetch step, and a step the gate cannot run (a `main`-only `if`). */
const QUEUE_ONLY_STEP =
	"      - name: Fetch the base\n        if: github.event_name == 'merge_group'\n        run: git fetch --depth=1 origin x\n"
const MAIN_ONLY_STEP =
	"      - name: Main only\n        if: github.ref == 'refs/heads/main'\n        run: npm run main-only\n"

/** The lines a probe script appended to its file. */
function linesOf(file: string): string[] {
	return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []
}

/** The probe script: it appends `<label> base=<BASE>` to `file`. */
function probeScript(params: { label: string; file: string }): string {
	return `echo "${params.label} base=$BASE label=$LABEL" >> ${shellQuote(params.file)}`
}

type CiPackage = {
	root: string
	probe: string
	other: string
	listed: string
	steps: GateStep[]
}

/**
 * A repository on `main` with a package whose lists declare one counting step and whose CI check job (`_check.yml`)
 * reads the base in the step `ci-probe` (`npm run ci-probe`) and holds a queue-only step, a step left to CI, and
 * `extraSteps`; then `feat/x` cut from `main` with one commit, checked out.
 */
function createCiPackage(
	params: { extraSteps?: string; listHook?: boolean; baseBranch?: string } = {},
): CiPackage {
	const folder = temporaryFolder('dialecte-ci-probes-')
	const probe = join(folder, 'probe.txt')
	const other = join(folder, 'other.txt')
	const listed = join(folder, 'listed.txt')
	const steps: GateStep[] = [
		{ name: 'count', run: `echo "listed base=[$BASE]" >> ${shellQuote(listed)}` },
	]
	const root = createScratchRepository({
		'package.json': `${JSON.stringify({
			name: 'demo',
			scripts: {
				...WIRED_DEFAULT_SCRIPTS,
				'ci-probe': probeScript({ label: 'probe', file: probe }),
				'other-probe': probeScript({ label: 'other', file: other }),
			},
			dialecte: {
				...(params.baseBranch !== undefined && { baseBranch: params.baseBranch }),
				gate: {
					fast: steps,
					full: steps,
					...(params.listHook && { hook: steps }),
				},
			},
		})}\n`,
		'.gitignore': 'node_modules\n',
		'.github/workflows/ci.yml': CALLING_CI,
		'.github/workflows/_check.yml': checkWorkflow(
			`${QUEUE_ONLY_STEP}${baseReadingStep({ name: 'Probe the base', script: 'ci-probe' })}${MAIN_ONLY_STEP}${params.extraSteps ?? ''}`,
		),
	})
	git({ root, args: ['checkout', '-q', '-b', FEATURE_BRANCH] })
	writeFiles({ root, files: { 'src/a.ts': 'export {}\n', 'docs/notes.md': 'notes\n' } })
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '-m', 'feat: the work'] })
	return { root, probe, other, listed, steps }
}

function mergeBaseOf(root: string): string {
	return git({ root, args: ['merge-base', 'HEAD', 'main'] }).trim()
}

/** `main` gets the notes file the feature branch already has, and is merged in: the base moves, the tree does not. */
function mergeMainThatLeavesTheTree(root: string): void {
	git({ root, args: ['checkout', '-q', 'main'] })
	writeFiles({ root, files: { 'docs/notes.md': 'notes\n' } })
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '-m', 'docs: notes'] })
	git({ root, args: ['checkout', '-q', FEATURE_BRANCH] })
	git({ root, args: ['merge', '-q', '--no-ff', '--no-edit', 'main'] })
}

/** The mode command hashes of the package at `tree`. */
function hashesAt(params: {
	root: string
	packageJson: PackageJson
	gateBase: string
	tree: string
}): ModeCommandHashes {
	return readModeCommandHashes(params)
}

function treeOf(root: string): string {
	return git({ root, args: ['rev-parse', 'HEAD^{tree}'] }).trim()
}

const MODES = [
	{ label: '--fast', argv: [] as string[] },
	{ label: '--full', argv: ['--full'] },
]

describe('gate: the CI check job as derived steps', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	describe.each(MODES)('gate $label', ({ argv }) => {
		it('the listed step, then the step of _check.yml: its line ends (from CI check); the queue-only step has no line; the step left to CI has its line; exit 0', async () => {
			const { root, listed } = createCiPackage()

			const result = await runGateIn({ cwd: root, argv })

			const lines = result.output.split('\n')
			expect({
				exitCode: result.exitCode,
				order: lines
					.map((line) => /^ok +(count|ci-probe)\b/.exec(line)?.[1])
					.filter((name) => name !== undefined),
				listedSaw: linesOf(listed),
				derived: lines
					.filter((line) => /^ok +ci-probe\b/.test(line))
					.map((line) => line.endsWith('(from CI check)')),
				leftToCi: lines
					.filter((line) => line.startsWith('left to CI:'))
					.map((line) => line.split(' (')[0]),
				fetchLines: lines.filter((line) => line.includes('Fetch the base')).length,
			}).toEqual({
				exitCode: 0,
				order: ['count', 'ci-probe'],
				listedSaw: ['listed base=[]'],
				derived: [true],
				leftToCi: ['left to CI: Main only'],
				fetchLines: 0,
			})
		})

		it('the step reading BASE runs once with the merge-base of HEAD and the base branch in BASE', async () => {
			const { root, probe } = createCiPackage()
			const base = mergeBaseOf(root)

			await runGateIn({ cwd: root, argv })

			expect(linesOf(probe)).toEqual([`probe base=${base} label=plain`])
		})
	})

	it('gate --hook with a declared hook list → the derived step is answered or run with the same base in BASE', async () => {
		const { root, probe } = createCiPackage({ listHook: true })
		const base = mergeBaseOf(root)

		const result = await runHookIn({ cwd: root })

		expect({ exitCode: result.exitCode, ran: linesOf(probe) }).toEqual({
			exitCode: 0,
			ran: [`probe base=${base} label=plain`],
		})
	})

	it('no base commit (no base branch found: the base is the empty tree) → the step is left to CI (no base commit), never run with an empty BASE; exit 0', async () => {
		const { root, probe } = createCiPackage()
		git({ root, args: ['branch', '-m', 'main', 'trunk'] })

		const result = await runGateIn({ cwd: root, argv: [] })

		expect({
			exitCode: result.exitCode,
			ran: linesOf(probe),
			line: result.output.split('\n').filter((line) => line.startsWith('left to CI: ci-probe')),
		}).toEqual({
			exitCode: 0,
			ran: [],
			line: ['left to CI: ci-probe (no base commit)'],
		})
	})

	it('dialecte.baseBranch naming no branch, only a base-reading derived step needs the base → the gate refuses as for a scoped step, the probe never runs', async () => {
		const { root, probe } = createCiPackage({ baseBranch: 'nope' })

		const result = await runGateIn({ cwd: root, argv: [] })

		expect({
			failed: result.exitCode !== 0,
			names: result.output.includes('dialecte.baseBranch names nope'),
			ran: linesOf(probe),
		}).toEqual({ failed: true, names: true, ran: [] })
	})

	it('a plain env value of the step reaches it, and BASE is set for the base-reading step alone', async () => {
		const { root, probe, listed } = createCiPackage()
		const base = mergeBaseOf(root)

		await runGateIn({ cwd: root, argv: [] })

		expect({ probe: linesOf(probe), listed: linesOf(listed) }).toEqual({
			probe: [`probe base=${base} label=plain`],
			listed: ['listed base=[]'],
		})
	})

	it('a repository with no commit yet, gate --hook → the step is left to CI (no base commit), not run', async () => {
		const folder = temporaryFolder('dialecte-unborn-ci-')
		const probe = join(folder, 'probe.txt')
		const root = join(folder, 'pkg')
		// dialecte-allow raw-git-repository: an unborn repository commits nothing, so it needs no identity
		git({ root: temporaryFolder('dialecte-unborn-cwd-'), args: ['init', '-q', '-b', 'main', root] })
		writeFiles({
			root,
			files: {
				'package.json': `${JSON.stringify({
					name: 'demo',
					scripts: { 'ci-probe': probeScript({ label: 'probe', file: probe }) },
					dialecte: { gate: { fast: [], full: [], hook: [] } },
				})}\n`,
				'.github/workflows/ci.yml': CALLING_CI,
				'.github/workflows/_check.yml': checkWorkflow(
					baseReadingStep({ name: 'Probe the base', script: 'ci-probe' }),
				),
			},
		})
		git({ root, args: ['add', '-A'] })

		const result = await runGateIn({ cwd: root, argv: ['--hook'] })

		expect({
			ran: linesOf(probe),
			line: result.output.split('\n').filter((line) => line.startsWith('left to CI:')),
		}).toEqual({ ran: [], line: ['left to CI: ci-probe (no base commit)'] })
	})
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'gate: the CI check step runs the installed dialecte',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('gate --fast with a step npx --no-install dialecte ci check in _check.yml and an installed dialecte → the step runs the installed bin (it wrote its marker), never npx, its line ends (from CI check), exit 0', async () => {
			const root = createScratchRepository({
				'package.json': `${JSON.stringify({
					name: 'demo',
					scripts: { ...WIRED_DEFAULT_SCRIPTS },
					dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
				})}\n`,
				'.gitignore': 'node_modules/\n',
				'.github/workflows/ci.yml': CALLING_CI,
				'.github/workflows/_check.yml': checkWorkflow(
					'      - name: CI check\n        run: npx --no-install dialecte ci check\n',
				),
			})
			const installed = installFakeDialecte({ root, manifest: true })
			const npx = putFakeNpxFirstOnPath()

			const result = await runGateIn({ cwd: root, argv: [] })

			const ciCheckLine = result.output.split('\n').find((line) => /^ok +ci check\b/.test(line))
			expect({
				exitCode: result.exitCode,
				ciCheckLineEnds: ciCheckLine?.endsWith('(from CI check)'),
				installedSaw: linesOf(installed),
				npxSaw: linesOf(npx),
			}).toEqual({
				exitCode: 0,
				ciCheckLineEnds: true,
				installedSaw: ['ci check'],
				npxSaw: [],
			})
		})
	},
)

describe(
	'gate: the step runs again when the base moved or the workflow gained a step',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('a base that moved on the same tree → the derived step runs again with the new base, the fast record holds another command hash', async () => {
			const { root, probe } = createCiPackage()
			const firstBase = mergeBaseOf(root)
			await runGateIn({ cwd: root, argv: [] })
			const first = readRecordFile<GateRecord>({ root, name: FAST_RECORD_FILE })
			const firstTree = treeOf(root)
			mergeMainThatLeavesTheTree(root)
			const secondBase = mergeBaseOf(root)

			await runGateIn({ cwd: root, argv: [] })

			const second = readRecordFile<GateRecord>({ root, name: FAST_RECORD_FILE })
			expect({
				sameTree: treeOf(root) === firstTree,
				movedBase: secondBase !== firstBase,
				ran: linesOf(probe),
				hashesDiffer: first?.key?.commandHash !== second?.key?.commandHash,
			}).toEqual({
				sameTree: true,
				movedBase: true,
				ran: [`probe base=${firstBase} label=plain`, `probe base=${secondBase} label=plain`],
				hashesDiffer: true,
			})
		})

		it('a step added to _check.yml after a green run → the new step runs and its line is marked (from CI check)', async () => {
			const { root, other } = createCiPackage()
			await runGateIn({ cwd: root, argv: [] })
			const before = treeOf(root)
			writeFiles({
				root,
				files: {
					'.github/workflows/_check.yml': checkWorkflow(
						`${QUEUE_ONLY_STEP}${baseReadingStep({ name: 'Probe the base', script: 'ci-probe' })}${MAIN_ONLY_STEP}${baseReadingStep({ name: 'Other probe', script: 'other-probe' })}`,
					),
				},
			})
			git({ root, args: ['add', '-A'] })
			git({ root, args: ['commit', '-q', '-m', 'ci: another step'] })

			const result = await runGateIn({ cwd: root, argv: [] })

			expect({
				treeChanged: treeOf(root) !== before,
				exitCode: result.exitCode,
				ran: linesOf(other).length,
				line: result.output
					.split('\n')
					.some((line) => /^ok +other-probe\b.*\(from CI check\)$/.test(line)),
			}).toEqual({ treeChanged: true, exitCode: 0, ran: 1, line: true })
		})

		it('the mode command hashes of two trees that differ only by a step added to _check.yml differ', () => {
			const { root } = createCiPackage()
			const packageJson = readPackageJson(root)
			const gateBase = mergeBaseOf(root)
			const before = treeOf(root)
			writeFiles({
				root,
				files: {
					'.github/workflows/_check.yml': checkWorkflow(
						`${baseReadingStep({ name: 'Probe the base', script: 'ci-probe' })}${baseReadingStep({ name: 'Other probe', script: 'other-probe' })}`,
					),
				},
			})
			git({ root, args: ['add', '-A'] })
			git({ root, args: ['commit', '-q', '-m', 'ci: another step'] })
			const after = treeOf(root)

			expect({
				fast:
					hashesAt({ root, packageJson, gateBase, tree: before }).fast !==
					hashesAt({ root, packageJson, gateBase, tree: after }).fast,
				full:
					hashesAt({ root, packageJson, gateBase, tree: before }).full !==
					hashesAt({ root, packageJson, gateBase, tree: after }).full,
			}).toEqual({ fast: true, full: true })
		})
	},
)

describe(
	'the hashes of a step that reads the base',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		const baseReading: GateStep = {
			name: 'rules',
			run: 'dialecte rules --base "$BASE"',
			fromCi: true,
			readsBase: true,
		}

		it('hashGateStep and hashGateCommand of a base-reading step: another gate base → another hash, as for a scoped step', () => {
			const root = createScratchRepository()
			const head = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
			const emptyTree = git({ root, args: ['hash-object', '-t', 'tree', '/dev/null'] }).trim()

			expect({
				step:
					hashGateStep({ root, step: baseReading, gateBase: head }) !==
					hashGateStep({ root, step: baseReading, gateBase: emptyTree }),
				command:
					hashGateCommand({ steps: [baseReading], gateBase: head }) !==
					hashGateCommand({ steps: [baseReading], gateBase: emptyTree }),
			}).toEqual({ step: true, command: true })
		})
	},
)
