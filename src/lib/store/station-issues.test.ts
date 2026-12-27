/** The one reader of what a station may write, and its check of a lot's running or ending station. */
import { appendFileSync, chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { BLOCK_HAND_LINE, wholeTextOf } from '../../../test/gate-generator-lot.constants.ts'
import {
	createGeneratorLot,
	loseGeneratedTree,
	passingGate,
	runGeneratorByHand,
	setInputs,
} from '../../../test/gate-generator-lot.ts'
import { createStationLot, looseObjectOf } from '../../../test/lot-station-workspace.ts'
import { linkLot } from '../../../test/lot-stores.ts'
import { eventOf } from '../../../test/report-events.ts'
import { createScratchRepository, git, writeFiles } from '../../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../../test/scratch-tree.ts'
import { createStationTreeLot } from '../../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { STATIONS } from '../stations/station-agents.constants.ts'
import { declarationOfManifest } from '../tdd/package-declaration.ts'
import { readSyncOutputs } from '../tdd/tdd-files.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { runningStationCheck, stationIssuesCheck, stationIssuesOf } from './station-issues.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GeneratorLot } from '../../../test/gate-generator-lot.types.ts'
import type { StationLot } from '../../../test/lot-station-workspace.types.ts'
import type { StationCheck } from './station-check.types.ts'
import type { StationIssue, StationIssuesInput as Input } from './station-issues.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const PACKAGE = '{ "name": "scratch", "type": "module" }\n'
const REAL = 'export const a = 2\n'
const STUB = "export function s(): never {\n\tthrow new Error('not implemented: s')\n}\n"
const TEST = "import { a } from './a.ts'\nvoid a\nvoid 1\n"
const AT = '2026-11-12T10:00:00.000Z'
const [WRITER, BUILDER] = ['test-writer', 'implementer']

function issue(file: string, kind: StationIssue['kind'], reason: StationIssue['reason']) {
	return { file, kind, reason }
}
const realA = issue('src/a.ts', 'production', 'not-a-stub')
const kindA = issue('src/a.ts', 'production', 'kind')
const testA = issue('src/a.test.ts', 'test', 'kind')

/** What `stationIssuesOf` is asked of `root`; the call stays in each case's `expect`. */
function asked(root: string, station: string, fromTree: string, more: Partial<Input> = {}): Input {
	const read = {
		packageJson: readPackageJson(root),
		declaration: declarationOfManifest(readPackageJson(root)),
		syncOutputs: readSyncOutputs(root),
	}
	return { root, station, fromTree, events: [], ...read, ...more }
}

type Change = (root: string) => void

function put(files: Record<string, string>): Change {
	return (root) => writeFiles({ root, files })
}
function removeA(root: string): void {
	rmSync(join(root, 'src/a.ts'))
}
function commitA(root: string): void {
	writeFiles({ root, files: { 'src/a.ts': REAL } })
	git({ root, args: ['commit', '-q', '-a', '-m', 'inside the station'] })
}

const prod = put({ 'src/a.ts': REAL })
const test = put({ 'src/a.test.ts': TEST })
const both = put({ 'src/a.ts': REAL, 'src/a.test.ts': TEST })
const docs = put({ 'docs/x.md': 'x\n', 'README.md': 'y\n' })
const page = 'test/fixtures/page.md'
const json = issue('src/d.json', 'production', 'kind')
const stubS = issue('src/s.ts', 'production', 'kind')

const matrix: [string, string, Change, StationIssue[]][] = [
	['test-writer, a test file', WRITER, test, []],
	['test-writer, a new stub', WRITER, put({ 'src/s.ts': STUB }), []],
	['M1 test-writer, real production', WRITER, prod, [realA]],
	['test-writer, a JSON file', WRITER, put({ 'src/d.json': '{}\n' }), [json]],
	['test-writer, a deleted file', WRITER, removeA, [realA]],
	['a committed change counts', WRITER, commitA, [realA]],
	['implementer, a test file', BUILDER, test, [testA]],
	['M2 implementer, real production', BUILDER, prod, []],
	['implementer-strong, a test file', 'implementer-strong', test, [testA]],
	['fixer, both kinds', 'fixer', both, []],
	['reviewer, both kinds', 'reviewer', both, [testA, kindA]],
	['test-reviewer, production', 'test-reviewer', prod, [kindA]],
	['independent-reviewer, production', 'independent-reviewer', prod, [kindA]],
	['adjudicator, production', 'adjudicator', prod, [kindA]],
	['eval-runner, production', 'eval-runner', prod, [kindA]],
	['free markdown', 'reviewer', docs, []],
	['reviewer, a new stub', 'reviewer', put({ 'src/s.ts': STUB }), [stubS]],
	['markdown under test', BUILDER, put({ [page]: 'x\n' }), [issue(page, 'test', 'kind')]],
]

const COMMITTED = {
	'package.json': PACKAGE,
	'src/a.ts': 'export const a = 1\n',
	'src/a.test.ts': "import { a } from './a.ts'\nvoid a\n",
}

describe('stationIssuesOf', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(matrix)('%s', (_name, station, change, expected) => {
		const root = createScratchRepository(COMMITTED)
		const fromTree = treeOfWorkingFiles(root)
		change(root)

		expect(stationIssuesOf(asked(root, station, fromTree))).toEqual(expected)
	})

	it('toTree given, the worktree ignored', () => {
		const root = createScratchRepository({ 'package.json': PACKAGE })
		const fromTree = treeOfWorkingFiles(root)
		writeFiles({ root, files: { 'src/a.ts': REAL } })
		const toTree = treeOfWorkingFiles(root)
		writeFiles({ root, files: { 'src/b.ts': REAL } })

		expect(stationIssuesOf(asked(root, 'reviewer', fromTree, { toTree }))).toEqual([kindA])
	})

	it('a package below the top, its own names', () => {
		const top = createScratchRepository({ 'packages/a/package.json': PACKAGE })
		const fromTree = treeOfWorkingFiles(top)
		writeFiles({
			root: top,
			files: { 'packages/a/src/a.ts': REAL, 'packages/b/src/b.ts': REAL },
		})

		expect(stationIssuesOf(asked(join(top, 'packages/a'), 'reviewer', fromTree))).toEqual([kindA])
	})

	it('K23 generated file below the top', () => {
		const top = createScratchRepository({
			'packages/a/package.json': PACKAGE,
			'packages/a/src/x.ts': wholeTextOf('one'),
		})
		const root = join(top, 'packages/a')
		const before = treeOfWorkingFiles(top)
		writeFiles({ root, files: { 'src/x.ts': wholeTextOf('two') } })
		const after = treeOfWorkingFiles(top)
		const events = [gateRun({ before, after })]

		expect(stationIssuesOf(asked(root, 'test-writer', before, { events }))).toEqual([])
	})

	it('only the test-writer writes stubs', () => {
		const flagged = STATIONS.filter((definition) => 'stubs' in definition)

		expect(
			flagged.map((each) => [each.name, each.writes, (each as { stubs?: unknown }).stubs]),
		).toEqual([['test-writer', ['test'], true]])
	})
})

/** The step end of a gate that recorded the generator's trees. */
function gateRun(generated: { before: string; after: string }) {
	return eventOf({ id: 'ev-gate', at: AT, kind: 'step.end', generated })
}

/** A station event of the lot, `tree` the state it records (none for an older cli). */
function record(lot: StationLot, kind: 'start' | 'end', station: string, tree?: string) {
	const run = `run-${station}`
	const event = eventOf({
		id: `ev-${run}-${kind}`,
		at: AT,
		kind: `station.${kind}`,
		lot: lot.name,
		run,
		station,
		step: 1,
		stateTree: tree,
	})
	appendFileSync(lot.eventsFile, `${JSON.stringify(event)}\n`)
}

function treeOf(lot: StationLot): string {
	return treeOfWorkingFiles(lot.worktree)
}

function write(lot: StationLot, file: string, text: string): void {
	writeFiles({ root: lot.worktree, files: { [file]: text } })
}

/** A tree of the worktree holding `file` as `text`; a root note written after keeps git from rewriting the tree. */
function treeWith(lot: StationLot, file: string, text: string): string {
	write(lot, file, text)
	const tree = treeOf(lot)
	write(lot, 'notes.md', `after ${tree}\n`)
	return tree
}

function lose(lot: StationLot, revision: string): void {
	rmSync(looseObjectOf({ root: lot.worktree, revision }))
}

/** A tree lot with `station` running from the tree it has now. */
function running(station: string): { lot: StationLot; tree: string } {
	const lot = createStationTreeLot()
	const tree = treeOf(lot)
	record(lot, 'start', station, tree)
	return { lot, tree }
}

function damage(lot: StationLot): void {
	appendFileSync(lot.eventsFile, 'not an event\n')
}

const PRODUCTION_ROUTE =
	"route: production is the implementer's: a file you changed reads as it was at the start with `git show {tree}:./<file>` (resolved from the package root), a file you added moves out of the worktree; the test-writer writes only stubs (a new function, method or class whose body is `throw new Error('not implemented: <name>')`) and types"
const IMPLEMENTER_ROUTE =
	"route: test code is the test-writer's: undo the change (`git show {tree}:./<file>`; a new file moves out), end this station and start the test-writer"
const REVIEW_ROUTE =
	'route: a review station writes nothing: undo the change (`git show {tree}:./<file>`) and report it as a finding'
const MERGE_LINE =
	'files a merge brought in are not yours to undo: go back to before that merge, end this station, then merge between stations'
const GENERATOR_LINE =
	"a file the gate's own generators wrote is not counted; a gate still running may have written one: wait for its end, then run this call again"

const UNREAD_ROUTE = 'route: repair what that line names, then run this call again'
const PERMISSION_LINE =
	'git may not read what it names: restore the permissions, then run the call again'

const NO_START_TREE = `the start of run run-test-writer (${AT}) recorded no tree`
const START_TREE_GONE = `git no longer holds the tree of the start of run run-test-writer (${AT})`
const END_TREE_GONE = `git no longer holds the tree of the end of run run-test-reviewer (${AT})`
const MID_MERGE = 'a merge or a rebase is in progress in the worktree'
const CHANGED_SINCE = `changed since the end of run run-test-reviewer (${AT}), maybe before the start: src/a.ts`
const TEXT_GONE = 'git no longer holds the text the station started with of: '
const NO_WORKTREE = 'the worktree is gone'
const CLOSED_X = 'changed between two recorded starts, can no longer be undone: src/x.ts'
const DAMAGED = '1 line(s) of events.jsonl cannot be read, one of them may be the last end'

function unchecked(reason: string): StationCheck {
	return { kind: 'unchecked', reason }
}
const clear: StationCheck = { kind: 'clear' }
const ROUTES: Record<string, string> = {
	'test-writer': PRODUCTION_ROUTE,
	implementer: IMPLEMENTER_ROUTE,
	reviewer: REVIEW_ROUTE,
}

/** The refusal of `file` in the run of `station`. */
function edited(
	lot: StationLot,
	tree: string,
	file = 'src/a.ts',
	station = 'test-writer',
	kind: StationIssue['kind'] = 'production',
) {
	const route = ROUTES[station]
	const head = `tdd red: the ${station} station of ${lot.name} wrote files it may not write since its start (run run-${station}, tree ${tree}):`
	const lines = [head, `  ${kind} ${file}`, route, MERGE_LINE, GENERATOR_LINE]
	return {
		kind: 'edited' as const,
		lines: lines.map((line) => line.replaceAll('{tree}', tree)),
	}
}

type Given = {
	lot: StationLot
	expected: StationCheck
	run?: string
	noWorktree?: true
}

/** A test-writer running, a passing gate over `inputs`, then `after`; `file` is refused, else clear. */
async function gated(params: {
	inputs: { x?: string; block?: string }
	after?: (lot: GeneratorLot) => void
	file?: string
}): Promise<Given> {
	const lot = createGeneratorLot()
	const tree = treeOf(lot)
	record(lot, 'start', WRITER, tree)
	setInputs({ lot, inputs: params.inputs })
	await passingGate({ lot })
	params.after?.(lot)
	return {
		lot,
		expected: params.file ? edited(lot, tree, params.file) : clear,
	}
}

/** A reviewer's head stretch: `x` generated (then `hand`), committed, the next start, then the run recorded. */
function headStretch(hand?: string): Given {
	const lot = createGeneratorLot()
	const tree = treeOf(lot)
	record(lot, 'start', 'reviewer', tree)
	write(lot, 'src/x.ts', wholeTextOf('two'))
	const after = treeOf(lot)
	write(lot, 'src/x.ts', hand ?? wholeTextOf('two'))
	git({
		root: lot.worktree,
		args: ['commit', '-q', '-a', '-m', 'inside the station'],
	})
	record(lot, 'start', 'test-writer', treeOf(lot))
	const run = { ...gateRun({ before: tree, after }), lot: lot.name }
	appendFileSync(lot.eventsFile, `${JSON.stringify(run)}\n`)
	// the head stretch is closed by the next start: a hand edit in it is said, not refused
	const expected = hand === undefined ? clear : unchecked(CLOSED_X)
	return { lot, expected, run: 'run-reviewer' }
}

/** A start with no tree after an end, production changed since when `text` is given. */
function standIn(text?: string): StationLot {
	const lot = createStationTreeLot()
	record(lot, 'end', 'test-reviewer', treeOf(lot))
	record(lot, 'start', 'test-writer')
	if (text !== undefined) write(lot, 'src/a.ts', text)
	return lot
}

/** `station` started over `file`, changed again since, its start text no longer held. */
function textGone(station: string, file: string): Given {
	const lot = createStationTreeLot()
	const tree = treeWith(lot, file, 'export const started = 1\n')
	record(lot, 'start', station, tree)
	write(lot, file, 'export const started = 2\n')
	lose(lot, `${tree}:${file}`)
	return { lot, expected: unchecked(`${TEXT_GONE}${file}`) }
}

function midMerge(enter: (gitFolder: string, head: string) => void): Given {
	const { lot } = running(WRITER)
	write(lot, 'src/a.ts', REAL)
	enter(join(lot.worktree, '.git'), git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }))
	return { lot, expected: unchecked(MID_MERGE) }
}
function merging(): Given {
	return midMerge((folder, head) => writeFileSync(join(folder, 'MERGE_HEAD'), head))
}
function rebasing(): Given {
	return midMerge((folder) => void mkdirSync(join(folder, 'rebase-merge')))
}

/** A squash message left behind while a test-writer changed production: the check still judges. */
function squashed(): Given {
	const { lot, tree } = running(WRITER)
	write(lot, 'src/a.ts', REAL)
	writeFileSync(join(lot.worktree, '.git', 'SQUASH_MSG'), 'Squashed commit of the following:\n')
	return { lot, expected: edited(lot, tree) }
}

/** A test-writer running, then production changed, a damaged line added, or both. */
function ran(params: { change?: true; damaged?: true; noWorktree?: true }): Given {
	const { lot, tree } = running(WRITER)
	const before = params.damaged ? unchecked(DAMAGED) : clear
	if (params.change) write(lot, 'src/a.ts', REAL)
	const expected = params.change ? edited(lot, tree) : before
	if (params.damaged) damage(lot)
	return { lot, expected, noWorktree: params.noWorktree }
}

/** A lot with no tree on its start: a damaged line, an end after the start, or production changed. */
function bare(params: { start?: string; end?: true; damaged?: true; reason?: string }): Given {
	const lot = createStationTreeLot()
	if (params.start) record(lot, 'start', params.start)
	if (params.end) record(lot, 'end', 'test-reviewer', treeOf(lot))
	if (params.damaged) damage(lot)
	write(lot, 'src/a.ts', REAL)
	return { lot, expected: params.reason ? unchecked(params.reason) : clear }
}
function treesGone(): Given {
	const lot = createStationTreeLot()
	const ended = treeWith(lot, 'notes.md', 'end\n')
	record(lot, 'end', 'test-reviewer', ended)
	const started = treeWith(lot, 'notes.md', 'start\n')
	record(lot, 'start', WRITER, started)
	lose(lot, ended)
	lose(lot, started)
	return { lot, expected: unchecked(`${START_TREE_GONE}; ${END_TREE_GONE}`) }
}
function unreadable(): Given {
	const lot = createStationTreeLot()
	const tree = treeWith(lot, 'src/a.ts', REAL)
	record(lot, 'start', WRITER, tree)
	chmodSync(looseObjectOf({ root: lot.worktree, revision: `${tree}:src` }), 0)
	const prefix = `^tdd red: whether the test-writer station of ${lot.name} wrote only what it may is not known: `
	const head = expect.stringMatching(new RegExp(`${prefix}[\\s\\S]*Permission denied`))
	const lines = [head, UNREAD_ROUTE, PERMISSION_LINE]
	return { lot, expected: { kind: 'unread', lines } }
}
function folderGone(): Given {
	const lot = createStationLot()
	record(lot, 'start', WRITER, '0'.repeat(40))
	return { lot, expected: unchecked(NO_WORKTREE), run: `run-${WRITER}` }
}
function loseBefore(lot: GeneratorLot): void {
	loseGeneratedTree({ lot, side: 'before' })
}
function editByHand(lot: StationLot): void {
	write(lot, 'src/x.ts', wholeTextOf('hand'))
}
function commitAll(lot: StationLot): void {
	git({
		root: lot.worktree,
		args: ['commit', '-q', '-a', '-m', 'inside the station'],
	})
}
function byHandOnly(): Given {
	const lot = createGeneratorLot()
	const tree = treeOf(lot)
	record(lot, 'start', WRITER, tree)
	setInputs({ lot, inputs: { x: 'two' } })
	runGeneratorByHand({ lot })
	return { lot, expected: edited(lot, tree, 'src/x.ts') }
}
/** A stub on the hand-written line, the only one the generator keeps. */
function stubbedBlock(value: string): string {
	const stub = STUB.replace(/\n\t?/g, ' ')
	return `${stub}${BLOCK_HAND_LINE}// generated\nexport const b = '${value}'\n`
}
async function stubThenRun(): Promise<Given> {
	const lot = createGeneratorLot()
	const tree = treeOf(lot)
	record(lot, 'start', WRITER, tree)
	write(lot, 'src/block.ts', stubbedBlock('one'))
	setInputs({ lot, inputs: { block: 'two' } })
	await passingGate({ lot })
	return { lot, expected: edited(lot, tree, 'src/block.ts') }
}
function stubAfter(lot: StationLot): void {
	write(lot, 'src/block.ts', stubbedBlock('two'))
}

/** An implementer's run whose changed file is a test file. */
function implementerTest(): Given {
	const { lot, tree } = running(BUILDER)
	write(lot, 'src/a.test.ts', TEST)
	return { lot, expected: edited(lot, tree, 'src/a.test.ts', BUILDER, 'test') }
}

/** No start tree, six files added since the end: five are named, the sixth counted. */
function sixChanged(): Given {
	const lot = standIn()
	const added = [1, 2, 3, 4, 5, 6].map((number) => `src/b${number}.ts`)
	writeFiles({
		root: lot.worktree,
		files: Object.fromEntries(added.map((file) => [file, REAL])),
	})
	const shown = 'src/b1.ts, src/b2.ts, src/b3.ts, src/b4.ts, src/b5.ts, and 1 more'
	return { lot, expected: unchecked(CHANGED_SINCE.replace('src/a.ts', shown)) }
}

const checks: [string, () => Given | Promise<Given>][] = [
	['no difference', () => ran({})],
	['real production', () => ran({ change: true })],
	[
		'identity with no worktree',
		() => ({ ...ran({ change: true, noWorktree: true }), expected: clear }),
	],
	['K1 no start tree, nothing changed', () => ({ lot: standIn(), expected: clear })],
	[
		'K2 no start tree, file changed',
		() => ({ lot: standIn(REAL), expected: unchecked(CHANGED_SINCE) }),
	],
	['K2b six changed files, five shown', sixChanged],
	['K3 no start tree and no end', () => bare({ start: WRITER, reason: NO_START_TREE })],
	[
		'K4 last end later than the start',
		() => bare({ start: WRITER, end: true, reason: NO_START_TREE }),
	],
	['K5 start and end trees gone', treesGone],
	['K6 a start subtree unreadable', unreadable],
	['K7 a merge in progress', merging],
	['K7b a rebase in progress', rebasing],
	['K7c a squash merge left behind, still judged', squashed],
	['K8 production start text gone', () => textGone(WRITER, 'src/a.ts')],
	['K9 damaged line, nothing changed', () => ran({ damaged: true })],
	['K10 damaged line and an issue', () => ran({ change: true, damaged: true })],
	['K10b implementer, a test file', implementerTest],
	['K11 no running station', () => bare({})],
	['K11b none running, damaged line', () => bare({ damaged: true })],
	['K12 fixer, start tree lost', () => bare({ start: 'fixer' })],
	['K13 worktree folder gone', folderGone],
	['K14 test start text gone', () => textGone(BUILDER, 'src/a.test.ts')],
	['K15 the gate generator wrote', () => gated({ inputs: { x: 'two' } })],
	[
		'K16 then edited by hand',
		() => gated({ inputs: { x: 'two' }, after: editByHand, file: 'src/x.ts' }),
	],
	['K17 generator run by hand', byHandOnly],
	[
		'K18 the run tree lost',
		() => gated({ inputs: { x: 'two' }, after: loseBefore, file: 'src/x.ts' }),
	],
	['K19 generated then committed', () => gated({ inputs: { x: 'two' }, after: commitAll })],
	['K20 a stub, then the run', stubThenRun],
	[
		'K20b the run, then a stub',
		() =>
			gated({
				inputs: { block: 'two' },
				after: stubAfter,
				file: 'src/block.ts',
			}),
	],
	['K21 head stretch, generated', () => headStretch()],
	['K22 head stretch, hand edit', () => headStretch(wholeTextOf('hand'))],
]

describe('stationIssuesCheck', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(checks)('%s', async (_name, given) => {
		const { lot, expected, run, noWorktree } = await given()
		const { lotFolder } = lot
		const input = readLotStateInput({
			lotFolder,
			registry: registryOfLotFolder(lotFolder),
		})!
		const identity = noWorktree ? { ...input.identity, worktree: null } : input.identity

		const asking = {
			input: { ...input, identity },
			lotFolder,
			verb: 'tdd red',
			run,
		}

		expect(stationIssuesCheck(asking)).toEqual(expected)
	})
})

describe('runningStationCheck', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a package below the top: its own files', () => {
		const lot = createStationTreeLot()
		linkLot({ worktree: lot.worktree, lotFolder: lot.lotFolder })
		write(lot, 'packages/a/package.json', PACKAGE)
		write(lot, 'packages/a/src/a.ts', 'export const a = 1\n')
		git({ root: lot.worktree, args: ['add', '-A'] })
		git({
			root: lot.worktree,
			args: ['commit', '-q', '-m', 'a package below the top'],
		})
		const tree = treeOf(lot)
		record(lot, 'start', WRITER, tree)
		write(lot, 'packages/a/test/helper.ts', 'export const helper = 1\n')
		write(lot, 'packages/a/src/a.ts', REAL)
		write(lot, 'packages/b/src/b.ts', REAL)

		const check = runningStationCheck({
			cwd: join(lot.worktree, 'packages/a'),
			verb: 'tdd red',
		})

		const refused = edited(lot, tree)
		expect(check).toEqual({ kind: 'refused', lines: refused.lines })
	})
})
