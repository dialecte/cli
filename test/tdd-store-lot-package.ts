/**
 * A vitest package that is the worktree of a working store lot, for the tdd tests whose `accept` or `revised` entries
 * must count: the lot store holds their evidence only when the lot's verbs record them, never
 * when the lot file is written by hand. The scratch repository keeps its own `.git` folder (the ledger stays at
 * `.git/dialecte-tdd.json`); the lot's identity names it as the worktree and `.dialecte/lot` links it to the lot
 * folder, so tdd and the verbs reach the store. The workspace stubs the environment (`XDG_STATE_HOME`, git's config):
 * the caller restores it (`vi.unstubAllEnvs`).
 */
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	realpathSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { basename, join } from 'node:path'

import { readEvents } from '../src/lib/events/read-events.ts'
import { computeStateTree } from '../src/lib/gate-records/state-hash.ts'
import { shellQuote } from '../src/lib/shell-quote.ts'
import { LOT_LINK_SEGMENTS, STORE_FILES } from '../src/lib/store/store.constants.ts'
import { readLedger } from '../src/lib/tdd/tdd-files.ts'
import { TDD_LEDGER_FILE } from '../src/lib/tdd/tdd.constants.ts'
import {
	BLOCK_HAND_LINE,
	GENERATOR_SCRIPT,
	GENERATOR_STEPS,
	blockTextOf,
	wholeTextOf,
} from './gate-generator-lot.constants.ts'
import { lotCommand } from './lot-command.ts'
import { RUN_TOKEN } from './lot-station-workspace.constants.ts'
import {
	createStationLot,
	isWalkRecord,
	recordWalkUpTo,
	withRunTokenIn,
} from './lot-station-workspace.ts'
import { eventOf } from './report-events.ts'
import { git, temporaryFolder, writeFiles } from './scratch-repository.ts'
import { VITEST_FOLDER } from './scratch-vitest-package.constants.ts'
import {
	ACCEPT_PERSON,
	REVISED_IN_STATION_AT,
	TEST_WRITER_START,
} from './tdd-store-lot-package.constants.ts'

import type { RebuiltLot } from './carry-tdd-workspace.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'

/** The lot's worktree (a vitest package whose base commit holds `files`, with `dialecte` in its package.json) and the lot. */
export function createLotVitestPackage(
	params: { files?: Record<string, string>; dialecte?: Record<string, unknown> } = {},
): { root: string; lot: StationLot } {
	const lot = createStationLot({ repositoryIsWorktree: true })
	const root = lot.cwd
	writeFiles({
		root,
		files: {
			'package.json': `${JSON.stringify(
				{
					name: 'demo',
					type: 'module',
					devDependencies: { vitest: '^4.1.8' },
					...(params.dialecte && { dialecte: params.dialecte }),
				},
				null,
				'\t',
			)}\n`,
			'.gitignore': 'node_modules\n.dialecte/\n',
			...params.files,
		},
	})
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: a vitest package'] })
	mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true })
	symlinkSync(VITEST_FOLDER, join(root, 'node_modules', 'vitest'))
	symlinkSync(join('..', 'vitest', 'vitest.mjs'), join(root, 'node_modules', '.bin', 'vitest'))
	mkdirSync(join(root, '.dialecte'), { recursive: true })
	symlinkSync(lot.lotFolder, join(root, '.dialecte', 'lot'))
	return { root, lot }
}

/** A lot verb run in `root` that must succeed: throws with its output otherwise, so a fixture never stands half made. */
export async function lotVerbIn(params: {
	root: string
	argv: string[]
	now: Date
}): Promise<void> {
	const result = await lotCommand({ cwd: params.root, argv: params.argv, now: params.now })
	if (result.exitCode !== 0)
		throw new Error(`lot ${params.argv.join(' ')} failed (${result.exitCode}): ${result.output}`)
}

/** The lot's test-writer station started from its worktree (the lot named by its full name). */
export async function startTestWriter(params: {
	root: string
	lot: Pick<StationLot, 'name'>
}): Promise<void> {
	await lotVerbIn({
		root: params.root,
		argv: ['station', params.lot.name, 'start', 'test-writer', '--step', '1'],
		now: TEST_WRITER_START,
	})
}

/** `entries` (a case, a file or a glob, each with its reason) declared revised by `lot revised` in the worktree. */
export async function reviseEntries(params: {
	root: string
	entries: ReadonlyArray<{ case: string; reason: string }>
}): Promise<void> {
	for (const entry of params.entries)
		await lotVerbIn({
			root: params.root,
			argv: ['revised', entry.case, entry.reason],
			now: REVISED_IN_STATION_AT,
		})
}

/** `entries` declared revised as a lot does it: its test-writer station started, then `lot revised` for each. */
export async function reviseInStation(params: {
	root: string
	lot: Pick<StationLot, 'name'>
	entries: ReadonlyArray<{ case: string; reason: string }>
}): Promise<void> {
	await startTestWriter(params)
	await reviseEntries(params)
}

/** `lot accept <case> <reason>` in the worktree: the evidence a tdd red recorded (the base verdict) makes it count. */
export async function acceptOnEvidence(params: {
	root: string
	testCase: string
	reason: string
	now: Date
}): Promise<void> {
	await lotVerbIn({
		root: params.root,
		argv: ['accept', params.testCase, params.reason],
		now: params.now,
	})
}

/**
 * A person's accept of `testCase` in the lot, signed from the lot repository's main checkout (`lot accept <case>
 * <reason> --by <person> --lot <lot>`), at `now` (`REVISED_IN_STATION_AT` unless said).
 * The verb's exit code: the case asserts it, so a refused accept fails it on an assertion.
 */
export async function personAcceptIn(params: {
	lot: Pick<RebuiltLot, 'start' | 'lotFolder'>
	testCase: string
	reason: string
	now?: Date
}): Promise<number> {
	const result = await lotCommand({
		cwd: params.lot.start.repository,
		argv: [
			'accept',
			params.testCase,
			params.reason,
			'--by',
			ACCEPT_PERSON,
			'--lot',
			basename(params.lot.lotFolder),
		],
		now: params.now ?? REVISED_IN_STATION_AT,
	})
	return result.exitCode
}

/**
 * The running test-writer of the lot of `root` ended, its test review approved and its implementer started, the walk's
 * other records between them written: production written after this call is the implementer's. Nothing to do when no test-writer is running.
 */
export async function handToImplementer(params: { root: string }): Promise<void> {
	const { root } = params
	const { lotFolder, eventsFile, name } = linkedLotOf(root)
	if (!hasRunningWriter(eventsFile)) return
	// after the runs' own step events: the walk reads the records in time order
	const now = new Date()
	const end = ['station', name, 'end', 'test-writer', '--run', RUN_TOKEN]
	await lotVerbIn({ root, argv: withRunTokenIn({ lotFolder, words: end }), now })
	const lot = { name, lotFolder, eventsFile, worktree: root }
	recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
	// the review runs through the verb, so the last end holds a tree, as a lot's does
	const review = ['station', name, 'start', 'test-reviewer', '--step', '1']
	await lotVerbIn({ root, argv: review, now })
	const approve = ['station', name, 'end', 'test-reviewer', '--run', RUN_TOKEN]
	const words = withRunTokenIn({ lotFolder, words: [...approve, '--verdict', 'approve'] })
	await lotVerbIn({ root, argv: words, now })
	recordWalkUpTo({ lot, station: 'implementer', step: 1 })
	await lotVerbIn({ root, argv: ['station', name, 'start', 'implementer', '--step', '1'], now })
}

/** The lot the worktree `root` links to: its folder, its events file and its name. */
function linkedLotOf(root: string): { lotFolder: string; eventsFile: string; name: string } {
	const lotFolder = realpathSync(join(root, ...LOT_LINK_SEGMENTS))
	return { lotFolder, eventsFile: join(lotFolder, STORE_FILES.events), name: basename(lotFolder) }
}

/** Whether the lot holds a test-writer start of its own (no walk record) with no end. */
function hasRunningWriter(eventsFile: string): boolean {
	const { events } = readEvents({ file: eventsFile })
	const writers = events.filter((event) => event.station === 'test-writer' && !isWalkRecord(event))
	return writers.some(
		(start) =>
			start.kind === 'station.start' &&
			!writers.some((end) => end.kind === 'station.end' && end.run === start.run),
	)
}

/** The lot of `root` and the run and tree of its last station start (no walk record). */
export function stationStartOf(root: string): { name: string; run: string; tree: string } {
	const { eventsFile, name } = linkedLotOf(root)
	const start = readEvents({ file: eventsFile })
		.events.filter((event) => event.kind === 'station.start' && !isWalkRecord(event))
		.at(-1)
	return { name, run: String(start?.run), tree: String(start?.stateTree) }
}

/**
 * A test-reviewer end holding the tree of `root` now, then a test-writer start with no tree (as an older cli wrote it),
 * appended to the lot's events; the lot's name.
 */
export function recordOlderCliStart(params: { root: string; at: string }): string {
	const { root, at } = params
	const { eventsFile, name } = linkedLotOf(root)
	const common = { at, lot: name, step: 1 }
	const records = [
		eventOf({
			...common,
			id: 'ev-older-end',
			kind: 'station.end',
			station: 'test-reviewer',
			run: 'run-older-end',
			stateTree: computeStateTree(root),
		}),
		eventOf({
			...common,
			id: 'ev-older-start',
			kind: 'station.start',
			station: 'test-writer',
			run: 'run-older-start',
		}),
	]
	appendFileSync(eventsFile, records.map((record) => `${JSON.stringify(record)}\n`).join(''))
	return name
}

/** The kinds of the step events the lot of `root` holds. */
export function stepEventKindsOf(root: string): string[] {
	const { events } = readEvents({ file: linkedLotOf(root).eventsFile })
	return events.filter((event) => event.kind.startsWith('step.')).map((event) => event.kind)
}

/**
 * The lines refusing `verb` over the production files `files` of the running test-writer of `root`, under `route`
 * (the production route unless said).
 */
export function stationRefusalLines(params: {
	verb: string
	root: string
	files: string[]
	route?: string
	/** The route lines printed before `route`. */
	routesBefore?: string[]
}): string[] {
	const PRODUCTION_ROUTE =
		"route: production is the implementer's: a file you changed reads as it was at the start with `git show {tree}:./<file>` (resolved from the package root), a file you added moves out of the worktree; the test-writer writes only stubs (a new function, method or class whose body is `throw new Error('not implemented: <name>')`) and types"
	const MERGE_LINE =
		'files a merge brought in are not yours to undo: go back to before that merge, end this station, then merge between stations'
	const GENERATOR_LINE =
		"a file the gate's own generators wrote is not counted; a gate still running may have written one: wait for its end, then run this call again"
	const { verb, files, route = PRODUCTION_ROUTE, routesBefore = [] } = params
	const { name, run, tree } = stationStartOf(params.root)
	return [
		`${verb}: the test-writer station of ${name} wrote files it may not write since its start (run ${run}, tree ${tree}):`,
		...files.map((file) => `  production ${file}`),
		...routesBefore,
		route.replaceAll('{tree}', tree),
		MERGE_LINE,
		GENERATOR_LINE,
	]
}

/** The `!` line of `verb` whose check of the test-writer of `lot` could not be settled. */
export function stationUncheckedLine(params: {
	verb: string
	lot: string
	reason: string
}): string {
	const { verb, lot, reason } = params
	return `! ${verb}: not checked: whether the test-writer station of ${lot} wrote only what it may: ${reason}`
}

/** A vitest lot whose package's fast gate runs its generator (`inputs` say what it writes), its test-writer started. */
export async function generatorWriterPackage(params: {
	files: Record<string, string>
}): Promise<{ root: string; lot: StationLot & { inputs: string } }> {
	const inputs = temporaryFolder('dialecte-generator-inputs-')
	const script = join(temporaryFolder('dialecte-generator-script-'), 'generate.cjs')
	writeFileSync(script, GENERATOR_SCRIPT)
	const packageJson = {
		name: 'demo',
		type: 'module',
		devDependencies: { vitest: '^4.1.8' },
		scripts: {
			'schema:check': 'true',
			'schema:generate': `node ${shellQuote(script)} ${shellQuote(inputs)}`,
		},
		dialecte: { gate: { fast: GENERATOR_STEPS } },
	}
	const made = createLotVitestPackage({
		files: {
			...params.files,
			'package.json': `${JSON.stringify(packageJson)}\n`,
			'src/x.ts': wholeTextOf('one'),
			'src/block.ts': blockTextOf({ value: 'one', hand: BLOCK_HAND_LINE }),
		},
	})
	await startTestWriter(made)
	return { root: made.root, lot: { ...made.lot, inputs } }
}

/** A vitest test file importing `name` from `from`, one case per expression of `calls` under `describe('add')`. */
export function testFileOf(params: {
	name: string
	from: string
	calls: Record<string, string>
}): string {
	const { name, from, calls } = params
	return [
		`import { ${name} } from '${from}'`,
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		...Object.entries(calls).map(([title, call]) => `\tit('${title}', () => { ${call} })`),
		'})',
		'',
	].join('\n')
}

/** What a refused red run left of the lot of `root`: whether a ledger file is there, and its step events. */
export function leftByRefusalOf(root: string): { ledger: boolean; steps: string[] } {
	return { ledger: existsSync(join(root, '.git', TDD_LEDGER_FILE)), steps: stepEventKindsOf(root) }
}

/** The kind and flags of each receipt of the ledger of `root`. */
export function receiptKindsOf(root: string): Array<{ kind: string; flags: string[] }> {
	const ledger = readLedger(root)
	if ('failure' in ledger) return []
	return ledger.entries.flatMap((entry) =>
		entry.kind === 'freeze' ? [] : [{ kind: entry.kind, flags: entry.flags ?? [] }],
	)
}
