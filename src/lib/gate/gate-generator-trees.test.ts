/**
 * What a generator run records: the state tree before and after its generators when they changed a file, on the step
 * end of `gate --fast`, `gate --full` and `gate --hook`, so a later reader can tell the gate's own writes from others.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { commitSetLotOf, lineViewOf } from '../../../test/commit-set-lot.ts'
import { runCliProcess } from '../../../test/forged-cli-run.ts'
import { runHookIn } from '../../../test/gate-hook.ts'
import { WIRED_DEFAULT_SCRIPTS } from '../../../test/rule-gaps-unwired.constants.ts'
import { stageIn } from '../../../test/scope-guard-lot.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import { runGateIn } from '../../../test/scratch-checks.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../../test/scratch-tree.ts'
import { createStepLot, stepEventsOf } from '../../../test/step-events-lot.ts'
import { shellQuote } from '../shell-quote.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { runStepGenerators } from './run-gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../../test/step-events-lot.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { GateStep } from './gate-config.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const FILE = 'src/out.ts'
const NEW_FILE = 'src/new.ts'

/** A generator: a shell command that writes `text` to `file`, then exits with `exit`. */
function writingCommand(params: { file: string; text: string; exit?: number }): string {
	const write = `require('fs').writeFileSync(${JSON.stringify(params.file)},${JSON.stringify(params.text)})`
	return `node -e ${shellQuote(write)}${params.exit ? `; exit ${params.exit}` : ''}`
}

/** The tree the worktree would be with `files`, each already there, written; the worktree left as it was. */
function treeWith(params: { root: string; files: Record<string, string> }): string {
	const { root, files } = params
	const held = Object.keys(files).map((file) => [file, readFileSync(join(root, file), 'utf8')])
	writeFiles({ root, files })
	const tree = treeOfWorkingFiles(root)
	writeFiles({ root, files: Object.fromEntries(held) })
	return tree
}

const CHECKS = ['one', 'two'] as const

/** The steps of the two generators of a package: `<name>:check`, its generator attached. */
function stepOf(name: (typeof CHECKS)[number]): GateStep {
	return { name, run: `npm run ${name}:check`, generator: `npm run ${name}:generate` }
}

type GeneratorsRow = {
	name: string
	/** The generator scripts, by the name of their check; a check without one has no generator. */
	scripts: Partial<Record<(typeof CHECKS)[number], string>>
	/** What the generators leave in the worktree; undefined when they change nothing. */
	writes: Record<string, string> | undefined
}

const generatorRows: GeneratorsRow[] = [
	{
		name: 'a generator that rewrites a tracked file',
		scripts: { one: writingCommand({ file: FILE, text: 'new\n' }) },
		writes: { [FILE]: 'new\n' },
	},
	{
		name: 'a generator that creates a file',
		scripts: { one: writingCommand({ file: NEW_FILE, text: 'made\n' }) },
		writes: { [NEW_FILE]: 'made\n' },
	},
	{
		name: 'two generators, one change each: before the first, after the last',
		scripts: {
			one: writingCommand({ file: FILE, text: 'new\n' }),
			two: writingCommand({ file: NEW_FILE, text: 'made\n' }),
		},
		writes: { [FILE]: 'new\n', [NEW_FILE]: 'made\n' },
	},
	{
		name: 'a generator that writes, then fails',
		scripts: { one: writingCommand({ file: FILE, text: 'new\n', exit: 1 }) },
		writes: { [FILE]: 'new\n' },
	},
	{
		name: 'a generator that rewrites the same content',
		scripts: { one: writingCommand({ file: FILE, text: 'old\n' }) },
		writes: undefined,
	},
	{
		name: 'a generator that fails without writing',
		scripts: { one: 'exit 1' },
		writes: undefined,
	},
]

describe('runStepGenerators: the trees', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each(generatorRows)('$name → its trees, none when nothing changed', async (row) => {
		const packageJson: PackageJson = {
			name: 'demo',
			scripts: Object.fromEntries(
				Object.entries(row.scripts).map(([name, script]) => [`${name}:generate`, script]),
			),
		}
		const root = createScratchRepository({
			'package.json': `${JSON.stringify(packageJson)}\n`,
			[FILE]: 'old\n',
		})
		const before = treeOfWorkingFiles(root)
		const steps = CHECKS.filter((name) => row.scripts[name] !== undefined).map(stepOf)

		const result = await runStepGenerators({ root, steps, packageJson })

		expect((result as { generated?: unknown }).generated).toEqual(
			row.writes && { before, after: treeOfWorkingFiles(root) },
		)
	})
})

/** The first content of the generated file of a lot package, and the one its generator writes. */
const STALE = "export const out = 'one'\n"
const FRESH = "export const out = 'two'\n"

type LotPackage = {
	lot: StepLot
	/** The file the generator reads: what it writes. */
	input: string
}

/** A lot whose committed package has a `skills` step with a generator that writes the input file's text. */
function createGeneratorStepLot(params: {
	/** The steps listed after the check. */
	later?: GateStep[]
	/** The generator exits 1 after writing. */
	failing?: boolean
}): LotPackage {
	const input = join(temporaryFolder('dialecte-generator-input-'), 'input')
	writeFileSync(input, FRESH)
	const write = `require('fs').copyFileSync(${JSON.stringify(input)},'${FILE}')`
	const steps = [{ name: 'skills', run: 'npm run skills:check' }, ...(params.later ?? [])]
	const lot = createStepLot({
		fast: steps,
		full: steps,
		extraPackage: {
			scripts: {
				...WIRED_DEFAULT_SCRIPTS,
				'skills:check': 'true',
				'skills:generate': `node -e ${shellQuote(write)}${params.failing ? '; exit 1' : ''}`,
			},
		},
		files: { [FILE]: STALE },
	})
	return { lot, input }
}

/** The end of the newest run of `step` the lot's events hold. */
function lastEndOf(params: { lot: StepLot; step: string }): Record<string, unknown> | undefined {
	return stepEventsOf(params.lot)
		.filter((event) => event.kind === 'step.end' && event.step === params.step)
		.at(-1)
}

/** The bound of the gate run as a process: a guard against a hang, under the case's own timeout. */
const INTERRUPTED_GATE_TIMEOUT = SCRATCH_REPOSITORY_TIMEOUT / 2

type GateRow = {
	name: string
	argv: string[]
	step: string
	later?: GateStep[]
	failing?: true
	/** What happens in the lot's worktree before the row's run. */
	seed: (params: { root: string; argv: string[] }) => Promise<void>
	expected: Record<string, unknown>
}

async function noSeed(): Promise<void> {}

/** The gate run once, then the stale file put back: the row's run is answered by the record. */
async function seedRecord(params: { root: string; argv: string[] }): Promise<void> {
	await runGateIn({ cwd: params.root, argv: params.argv })
	writeFiles({ root: params.root, files: { [FILE]: STALE } })
}

const gateRows: GateRow[] = [
	{ name: 'gate --fast', argv: [], step: 'gate-fast', seed: noSeed, expected: { exit: 0 } },
	{ name: 'gate --full', argv: ['--full'], step: 'gate-full', seed: noSeed, expected: { exit: 0 } },
	{
		name: 'gate --fast answered by a record',
		argv: [],
		step: 'gate-fast',
		seed: seedRecord,
		expected: { exit: 0, reuse: 'whole' },
	},
	{
		name: 'gate --fast with a failing step after the generators',
		argv: [],
		step: 'gate-fast',
		later: [{ name: 'later', run: 'false' }],
		seed: noSeed,
		expected: { exit: 1 },
	},
	{
		name: 'gate --fast with a generator that writes, then fails',
		argv: [],
		step: 'gate-fast',
		failing: true,
		seed: noSeed,
		expected: { exit: 1 },
	},
	{
		name: 'gate --fast whose tree moved while it ran',
		argv: [],
		step: 'gate-fast',
		later: [{ name: 'later', run: 'printf x >> README.md' }],
		seed: noSeed,
		expected: { outcome: 'tree moved' },
	},
]

describe('the gate step end: generated', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each(gateRows)('$name → its end carries the trees of its generators', async (row) => {
		const { lot } = createGeneratorStepLot(row)
		const root = lot.worktree
		await row.seed({ root, argv: row.argv })
		const before = treeOfWorkingFiles(root)
		const after = treeWith({ root, files: { [FILE]: FRESH } })

		await runGateIn({ cwd: root, argv: row.argv })

		expect(lastEndOf({ lot, step: row.step })).toMatchObject({
			...row.expected,
			generated: { before, after },
		})
	})

	it('gate --fast interrupted after its generators → its end carries the trees of its generators', async () => {
		// the step after the generators signals the gate, its parent, and waits to be stopped
		const { lot } = createGeneratorStepLot({
			later: [{ name: 'later', run: 'kill -TERM $PPID; sleep 30' }],
		})
		const root = lot.worktree
		const before = treeOfWorkingFiles(root)
		const after = treeWith({ root, files: { [FILE]: FRESH } })

		const run = await runCliProcess({
			argv: ['gate', '--fast'],
			cwd: root,
			timeout: INTERRUPTED_GATE_TIMEOUT,
		})

		const end = lastEndOf({ lot, step: 'gate-fast' })
		expect({ timedOut: run.timedOut, outcome: end?.outcome, generated: end?.generated }).toEqual({
			timedOut: false,
			outcome: 'interrupted',
			generated: { before, after },
		})
	})

	it('gate --fast whose generator changes nothing → its end has no generated', async () => {
		const { lot, input } = createGeneratorStepLot({})
		writeFileSync(input, STALE)

		await runGateIn({ cwd: lot.worktree, argv: [] })

		const end = lastEndOf({ lot, step: 'gate-fast' })
		expect({ exit: end?.exit, generated: end?.generated }).toEqual({
			exit: 0,
			generated: undefined,
		})
	})
})

type Trees = { before: string; after: string }

function theTrees(trees: Trees): Trees {
	return trees
}

function noTrees(): undefined {
	return undefined
}

type HookRow = {
	name: string
	failing?: true
	/** What the generator writes. */
	writes: string
	/** The `generated` the end carries, given the trees around the generator. */
	generatedOf: (trees: Trees) => Trees | undefined
}

const hookRows: HookRow[] = [
	{ name: 'a generator that rewrites a file', writes: FRESH, generatedOf: theTrees },
	{
		name: 'a generator that writes, then fails',
		writes: FRESH,
		failing: true,
		generatedOf: theTrees,
	},
	{ name: 'a generator that changes nothing', writes: STALE, generatedOf: noTrees },
]

describe('the hook step end: generated', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each(hookRows)(
		'gate --hook, $name → its end carries the trees only when a file changed',
		async (row) => {
			const { lot, input } = createGeneratorStepLot(row)
			writeFileSync(input, row.writes)
			const root = lot.worktree
			const before = treeOfWorkingFiles(root)
			const after = treeWith({ root, files: { [FILE]: row.writes } })

			await runHookIn({ cwd: root })

			const end = lastEndOf({ lot, step: 'gate-hook' })
			expect({ ended: end !== undefined, generated: end?.generated }).toEqual({
				ended: true,
				generated: row.generatedOf({ before, after }),
			})
		},
	)
})

describe(
	'the hook step end in a package with no commit yet',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('gate --hook whose generator writes a file → the generator runs and its end has no generated', async () => {
			const { lot } = createGeneratorStepLot({})
			const root = lot.worktree
			// the lot's branch holds no commit: HEAD is unborn
			git({ root, args: ['checkout', '-q', '--orphan', 'unborn'] })

			await runHookIn({ cwd: root })

			const end = lastEndOf({ lot, step: 'gate-hook' })
			expect({
				written: readFileSync(join(root, FILE), 'utf8'),
				ended: end !== undefined,
				generated: end?.generated,
			}).toEqual({ written: FRESH, ended: true, generated: undefined })
		})
	},
)

/** The file of the second entry of the commit list below: a partial commit of the first one leaves it out. */
const LEFT_FILE = 'src/b1.ts'

describe(
	'the hook step end of a declared partial commit: generated',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('the generator rewrites a left-out file and the hook passes → its end carries the trees', async () => {
			const check = { name: 'skills', run: 'npm run skills:check' }
			const lot = commitSetLotOf({
				entries: [
					{ paths: ['src/in.ts', 'src/a1.ts'], message: 'feat: a' },
					{ paths: [LEFT_FILE], message: 'feat: b' },
				],
				baseFiles: {
					'package.json': `${JSON.stringify({
						name: 'demo',
						scripts: {
							'skills:check': 'true',
							'skills:generate': writingCommand({ file: LEFT_FILE, text: FRESH }),
						},
						dialecte: { gate: { fast: [check], full: [check] } },
					})}\n`,
				},
			})
			const root = lot.worktree
			stageIn({ root, files: { 'src/a1.ts': FRESH } })
			writeFiles({ root, files: { [LEFT_FILE]: STALE } })
			const before = treeOfWorkingFiles(root)
			const after = treeWith({ root, files: { [LEFT_FILE]: FRESH } })

			const result = await runHookIn({ cwd: root })

			const eventsFile = join(lot.lotFolder, STORE_FILES.events)
			const end = stepEventsOf({ eventsFile })
				.filter((event) => event.kind === 'step.end' && event.step === 'gate-hook')
				.at(-1)
			expect({ ...lineViewOf(result), generated: end?.generated }).toEqual({
				exitCode: 0,
				line: 'ok: entry 1 of 2: feat: a',
				generated: { before, after },
			})
		})
	},
)
