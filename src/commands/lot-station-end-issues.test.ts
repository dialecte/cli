/**
 * `lot station end` of a station that wrote files of a kind it may not write (G1-TE2 D8): refused with exit 2, nothing
 * recorded, the lines naming each file and the route; judged over the stretches where its run is the latest; a check
 * that cannot be settled lets the end go on with a `!` line, a read that fails refuses it.
 */
import { appendFileSync, chmodSync, rmSync } from 'node:fs'

import { createGeneratorLot, passingGate, setInputs } from '../../test/gate-generator-lot.ts'
import {
	damageObject,
	eventsOf,
	looseObjectOf,
	moveLineOf,
} from '../../test/lot-station-workspace.ts'
import { eventOf } from '../../test/report-events.ts'
import { ATTESTED_AGENT, ATTESTED_SESSION } from '../../test/runner-attestation.constants.ts'
import { attestationOf, attestedStation, judgingStation } from '../../test/runner-attestation.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../test/scratch-tree.ts'
import { commitOnBranch, createStationTreeLot } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { LOT_DEFINITION } from '../lib/command-map/definitions/lot.constants.ts'
import { ownProcessStartTime } from '../lib/process-start-time.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const AT = '2026-11-12T10:00:00.000Z'
const REAL = 'export const a = 2\n'
const STUB = "export function s(): never {\n\tthrow new Error('not implemented: s')\n}\n"
const TEST = "import { a } from './a.ts'\nvoid a\nvoid 'new'\n"
const DAMAGED = '1 line(s) of events.jsonl cannot be read, one of them may be the last end'
const UNREAD_ROUTE = 'route: repair what that line names, then run this call again'
const PERMISSION_LINE =
	'git may not read what it names: restore the permissions, then run the call again'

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

const JUDGING = ['reviewer', 'test-reviewer']
const WORDS: Readonly<Record<string, string[]>> = {
	'test-writer': [],
	implementer: [],
	fixer: ['--verdict', 'fixed'],
	reviewer: ['--verdict', 'fix-then-repass'],
	'test-reviewer': ['--verdict', 'approve'],
}

type Recorded = {
	kind: 'start' | 'end'
	station: string
	run?: string
	/** The state the event records; none for an older cli. */
	tree?: string
	ledgerEntries?: number
}

/** A station event of the lot written with no verb: a judging station's start carries its runner. */
function record(params: Recorded & { lot: StationLot }): void {
	const { lot, kind, station, tree, ledgerEntries } = params
	const run = params.run ?? `run-${station}`
	const attested = kind === 'start' && JUDGING.includes(station)
	const event = eventOf({
		id: `ev-${run}-${kind}`,
		at: AT,
		kind: `station.${kind}`,
		lot: lot.name,
		run,
		station,
		...(station === 'reviewer' || station === 'fixer' ? { round: 1 } : { step: 1 }),
		...(tree !== undefined && { stateTree: tree }),
		...(ledgerEntries !== undefined && { ledgerEntries }),
		...(attested && {
			session: ATTESTED_SESSION,
			runner: {
				session: ATTESTED_SESSION,
				agent: ATTESTED_AGENT,
				processStarted: ownProcessStartTime(),
			},
		}),
		pid: process.pid,
	})
	appendFileSync(lot.eventsFile, `${JSON.stringify(event)}\n`)
}

function treeOf(lot: StationLot): string {
	return treeOfWorkingFiles(lot.worktree)
}

/** The start of `station` over the tree the worktree has now; that tree. */
function start(params: { lot: StationLot; station: string }): string {
	const { lot, station } = params
	const tree = treeOf(lot)
	record({ lot, kind: 'start', station, tree })
	return tree
}

/** The end of the run of `station` recorded over the tree the worktree has now; that tree. */
function ended(params: { lot: StationLot; station: string; run?: string }): string {
	const { lot, station, run = `run-${station}` } = params
	const tree = treeOf(lot)
	record({ lot, kind: 'end', station, run, tree, ledgerEntries: 0 })
	return tree
}

/** The last end a case's station starts after: a test review's, with its tree and no ledger. */
function anchor(lot: StationLot): void {
	record({ lot, kind: 'start', station: 'test-reviewer', run: 'run-anchor' })
	ended({ lot, station: 'test-reviewer', run: 'run-anchor' })
}

function anchoredLot(): StationLot {
	const lot = createStationTreeLot()
	anchor(lot)
	return lot
}

function write(params: { lot: StationLot; file: string; text: string }): void {
	const { lot, file, text } = params
	writeFiles({ root: lot.worktree, files: { [file]: text } })
}

function commit(lot: StationLot): void {
	git({ root: lot.worktree, args: ['add', '-A'] })
	git({
		root: lot.worktree,
		args: ['commit', '-q', '-m', 'inside the station'],
	})
}

/** The end of the run of `station` through the verb: the call a case judges. */
function endOf(params: { lot: StationLot; station: string; more?: string[] }) {
	const { lot, station, more = [] } = params
	const before = eventsOf(lot).length
	const words = ['end', station, '--run', `run-${station}`, ...WORDS[station], ...more]
	const answered = judgingStation({ lot, words })
	return {
		exitCode: answered.exitCode,
		output: answered.output,
		written: eventsOf(lot).length - before,
	}
}

/** What an end that was not refused answered: its `!` lines and what its event records as not checked. */
function goneOnOf(params: { lot: StationLot; station: string }) {
	const { lot, station } = params
	const { exitCode, output, written } = endOf({ lot, station })
	const recorded = eventsOf(lot).at(-1) as unknown as { unchecked?: unknown }
	const marked = output.split('\n').filter((line) => line.startsWith('!'))
	return { exitCode, marked, written, unchecked: recorded.unchecked }
}

const SILENT_END = {
	exitCode: 0,
	marked: [],
	written: 1,
	unchecked: undefined,
}

/** The `!` line of the frozen check at an end. */
function frozenLine(reason: string): string {
	return `! lot station: not checked: whether frozen test code changed before this end: ${reason}; later checks start from this end`
}

/** The `!` line of this check. */
function ownLine(params: { lot: StationLot; station: string; reason: string }): string {
	const { lot, station, reason } = params
	return `! lot station: not checked: whether the ${station} station of ${lot.name} wrote only what it may: ${reason}`
}

/** The line of a judging end whose start, written raw here, recorded no change (RVC-1). */
function noContentLines(station: string): string[] {
	if (!JUDGING.includes(station)) return []
	return [
		`! lot station: not checked: whether the change moved during this review: its start (run run-${station}) recorded no change; this review covers nothing, review again`,
	]
}

function noStartTree(station: string): string {
	return `the start of run run-${station} (${AT}) recorded no tree`
}

/** The refusal of the run of `station` over `file`. */
function refusalOf(params: {
	lot: StationLot
	station: string
	tree: string
	file: string
	kind: 'test' | 'production'
	route: string
	/** The tree the route names; the start tree when the edit is in the first stretch. */
	routeTree?: string
}): string {
	const { lot, station, tree, file, kind, route, routeTree = tree } = params
	const head = `lot station: the ${station} station of ${lot.name} wrote files it may not write since its start (run run-${station}, tree ${tree}):`
	const routed = route.replaceAll('{tree}', routeTree)
	return [head, `  ${kind} ${file}`, routed, MERGE_LINE, GENERATOR_LINE].join('\n')
}

type Refused = {
	lot: StationLot
	station: string
	output: string
	more?: string[]
}

/** `station` started after the anchor end, then `file` written: what its end answers. */
function wrote(params: {
	station: string
	file: string
	text: string
	kind: 'test' | 'production'
	route: string
	more?: string[]
}): Refused {
	const { station, file, text, more } = params
	const lot = anchoredLot()
	const tree = start({ lot, station })
	write({ lot, file, text })
	return { lot, station, more, output: refusalOf({ ...params, lot, tree }) }
}

const realProduction = {
	file: 'src/a.ts',
	text: REAL,
	kind: 'production' as const,
}

function writerUnderReviewer(): Refused {
	const lot = anchoredLot()
	start({ lot, station: 'reviewer' })
	const tree = start({ lot, station: 'test-writer' })
	write({ lot, file: 'src/a.ts', text: REAL })
	const station = 'test-writer'
	const output = refusalOf({
		lot,
		station,
		tree,
		route: PRODUCTION_ROUTE,
		...realProduction,
	})
	return { lot, station, output }
}

const refused: [string, () => Refused][] = [
	[
		'E1 test-writer, real production',
		() =>
			wrote({
				station: 'test-writer',
				route: PRODUCTION_ROUTE,
				...realProduction,
			}),
	],
	[
		'E3 implementer, a test file',
		() =>
			wrote({
				station: 'implementer',
				file: 'src/b.test.ts',
				text: TEST,
				kind: 'test',
				route: IMPLEMENTER_ROUTE,
			}),
	],
	[
		// E3 adds a new file; here a committed test changes by whitespace only
		'E3w implementer, whitespace only',
		() =>
			wrote({
				station: 'implementer',
				file: 'src/a.test.ts',
				text: "import { a } from './a.ts'\n\nvoid a\n",
				kind: 'test',
				route: IMPLEMENTER_ROUTE,
			}),
	],
	[
		'E5 reviewer, production',
		() => wrote({ station: 'reviewer', route: REVIEW_ROUTE, ...realProduction }),
	],
	[
		'E5b test-reviewer, production',
		() =>
			wrote({
				station: 'test-reviewer',
				route: REVIEW_ROUTE,
				...realProduction,
			}),
	],
	[
		'E6 the failed word over issues',
		() =>
			wrote({
				station: 'test-writer',
				route: PRODUCTION_ROUTE,
				more: ['--verdict', 'failed'],
				...realProduction,
			}),
	],
	['E13 a top file and a package file', topAndPackage],
	['E14 package.json added meanwhile', packageAdded],
	['E18 closed and open issues', closedAndOpen],
	['E20 edited before and after', editedTwice],
	['E9 the open writer under a reviewer', writerUnderReviewer],
]

const BELOW = 'in a package below the worktree top: its settings are not read: packages/x'

/** `station` started with `packages/x` holding its own package.json, then `files` written. */
function startedOverPackage(params: { station: string; files: string[] }) {
	const { station, files } = params
	const lot = anchoredLot()
	write({ lot, file: 'packages/x/package.json', text: '{ "name": "x", "type": "module" }\n' })
	const tree = start({ lot, station })
	for (const file of files) write({ lot, file, text: TEST })
	return { lot, station, tree }
}

function topAndPackage(): Refused {
	const files = ['src/b.test.ts', 'packages/x/src/a.test.ts', 'packages/x/src/b.test.ts']
	const { lot, station, tree } = startedOverPackage({ station: 'implementer', files })
	const route = IMPLEMENTER_ROUTE
	const refusal = refusalOf({ lot, station, tree, file: 'src/b.test.ts', kind: 'test', route })
	return { lot, station, output: `${refusal}\n${ownLine({ lot, station, reason: BELOW })}` }
}

/** `packages/x` gets its package.json in the station, so it is judged; `packages/y` had one at the start. */
function packageAdded(): Refused {
	const lot = anchoredLot()
	const station = 'implementer'
	write({ lot, file: 'packages/y/package.json', text: '{ "name": "y", "type": "module" }\n' })
	const tree = start({ lot, station })
	write({ lot, file: 'packages/x/package.json', text: '{ "name": "x", "type": "module" }\n' })
	write({ lot, file: 'packages/x/src/a.test.ts', text: TEST })
	write({ lot, file: 'packages/y/src/a.test.ts', text: TEST })
	const file = 'packages/x/src/a.test.ts'
	const route = IMPLEMENTER_ROUTE
	const refusal = refusalOf({ lot, station, tree, file, kind: 'test', route })
	const line = ownLine({ lot, station, reason: BELOW.replace('packages/x', 'packages/y') })
	return { lot, station, output: `${refusal}\n${line}` }
}

const CLOSED = 'changed between two recorded starts, can no longer be undone: '

/** The closed stretch holds src/c.ts, the stretch since the writer's end holds src/a.ts. */
function closedAndOpen(): Refused {
	const lot = anchoredLot()
	const station = 'reviewer'
	const tree = start({ lot, station })
	write({ lot, file: 'src/c.ts', text: REAL })
	start({ lot, station: 'test-writer' })
	const routeTree = ended({ lot, station: 'test-writer' })
	write({ lot, file: 'src/a.ts', text: REAL })
	const route = REVIEW_ROUTE
	const refusal = refusalOf({ lot, station, tree, routeTree, route, ...realProduction })
	const line = ownLine({ lot, station, reason: `${CLOSED}src/c.ts` })
	return { lot, station, output: `${refusal}\n${line}` }
}

/** The same file edited before the writer's start and again after its end. */
function editedTwice(): Refused {
	const lot = anchoredLot()
	const station = 'reviewer'
	const tree = start({ lot, station })
	write({ lot, file: 'src/a.ts', text: 'export const a = 3\n' })
	start({ lot, station: 'test-writer' })
	const routeTree = ended({ lot, station: 'test-writer' })
	write({ lot, file: 'src/a.ts', text: REAL })
	const route = REVIEW_ROUTE
	const refusal = refusalOf({ lot, station, tree, routeTree, route, ...realProduction })
	const line = ownLine({ lot, station, reason: `${CLOSED}src/a.ts` })
	return { lot, station, output: `${refusal}\n${line}` }
}

type Passing = { lot: StationLot; station: string }

function stubsOnly(): Passing {
	const lot = anchoredLot()
	start({ lot, station: 'test-writer' })
	write({ lot, file: 'src/s.ts', text: STUB })
	write({ lot, file: 'src/a.test.ts', text: TEST })
	return { lot, station: 'test-writer' }
}
function fixerBoth(): Passing {
	const lot = anchoredLot()
	start({ lot, station: 'fixer' })
	write({ lot, file: 'src/a.ts', text: REAL })
	write({ lot, file: 'src/a.test.ts', text: TEST })
	return { lot, station: 'fixer' }
}
function fixerNoTree(): Passing {
	const lot = anchoredLot()
	record({ lot, kind: 'start', station: 'fixer' })
	write({ lot, file: 'src/a.ts', text: REAL })
	return { lot, station: 'fixer' }
}
function writerOpen(): Passing {
	const lot = anchoredLot()
	start({ lot, station: 'reviewer' })
	start({ lot, station: 'test-writer' })
	write({ lot, file: 'src/a.ts', text: REAL })
	return { lot, station: 'reviewer' }
}
/** A reviewer open while a test-writer starts, writes a test and ends. */
function reviewedAroundWriter(): { lot: StationLot; writerEnd: string } {
	const lot = anchoredLot()
	start({ lot, station: 'reviewer' })
	start({ lot, station: 'test-writer' })
	write({ lot, file: 'src/a.test.ts', text: TEST })
	return { lot, writerEnd: ended({ lot, station: 'test-writer' }) }
}
function writerEnded(): Passing {
	return { lot: reviewedAroundWriter().lot, station: 'reviewer' }
}
function thenImplementer(): Passing {
	const { lot } = reviewedAroundWriter()
	start({ lot, station: 'implementer' })
	write({ lot, file: 'src/a.ts', text: REAL })
	return { lot, station: 'reviewer' }
}
function reviewerNoTree(): Passing {
	const lot = anchoredLot()
	record({ lot, kind: 'start', station: 'reviewer' })
	start({ lot, station: 'implementer' })
	write({ lot, file: 'src/a.ts', text: REAL })
	return { lot, station: 'reviewer' }
}
async function generatedByGate(): Promise<Passing> {
	const lot = createGeneratorLot()
	anchor(lot)
	start({ lot, station: 'reviewer' })
	setInputs({ lot, inputs: { x: 'two' } })
	await passingGate({ lot })
	return { lot, station: 'reviewer' }
}

const passing: [string, () => Passing | Promise<Passing>][] = [
	// guards: green at the base too
	['E2 test-writer, stubs and a test', stubsOnly],
	['E4 fixer, both kinds', fixerBoth],
	['E4b fixer whose start has no tree', fixerNoTree],
]

/** Reviews that pass, their start written raw with no change (RVC-1): the end says it covers nothing. */
const passingReviews: [string, () => Passing | Promise<Passing>][] = [
	['E8 reviewer, a writer open', writerOpen],
	['E8 reviewer, a writer ended', writerEnded],
	['E8c writer ended, implementer open', thenImplementer],
	['E8d reviewer with no start tree', reviewerNoTree],
	['E11 a gate generator wrote', generatedByGate],
]

type Unsettled = {
	lot: StationLot
	station: string
	marked: string[]
	reason: string
}

/** An implementer whose start has no tree, then a test file the ledger never named. */
function noTreeStart(): Unsettled {
	const lot = anchoredLot()
	record({ lot, kind: 'start', station: 'implementer' })
	write({ lot, file: 'src/b.test.ts', text: TEST })
	const reason = `changed since the end of run run-anchor (${AT}), maybe before the start: src/b.test.ts`
	return {
		lot,
		station: 'implementer',
		reason,
		marked: [ownLine({ lot, station: 'implementer', reason })],
	}
}

/** The last end from an older cli (no tree, no count) and a start with no tree. */
function olderCli(): Unsettled {
	const lot = createStationTreeLot()
	record({ lot, kind: 'start', station: 'test-reviewer', run: 'run-anchor' })
	record({ lot, kind: 'end', station: 'test-reviewer', run: 'run-anchor' })
	record({ lot, kind: 'start', station: 'implementer' })
	write({ lot, file: 'src/b.test.ts', text: TEST })
	const endReason = `the end of run run-anchor (${AT}) recorded no tree`
	const own = `${noStartTree('implementer')}; ${endReason}`
	return {
		lot,
		station: 'implementer',
		// the event holds each reason once
		reason: `${endReason}; ${noStartTree('implementer')}`,
		marked: [frozenLine(endReason), ownLine({ lot, station: 'implementer', reason: own })],
	}
}

function damagedLine(): Unsettled {
	const lot = anchoredLot()
	start({ lot, station: 'implementer' })
	appendFileSync(lot.eventsFile, 'not an event\n')
	return {
		lot,
		station: 'implementer',
		reason: DAMAGED,
		marked: [frozenLine(DAMAGED), ownLine({ lot, station: 'implementer', reason: DAMAGED })],
	}
}

function tailLost(): Unsettled {
	const { lot, writerEnd } = reviewedAroundWriter()
	write({ lot, file: 'notes.md', text: 'after the end\n' })
	rmSync(looseObjectOf({ root: lot.worktree, revision: writerEnd }))
	const reason = `git no longer holds the tree of the end of run run-test-writer (${AT})`
	return {
		lot,
		station: 'reviewer',
		reason,
		marked: [ownLine({ lot, station: 'reviewer', reason }), ...noContentLines('reviewer')],
	}
}

/** The answer of an end of `station` that goes on with this check's line alone. */
function ownUnsettled(params: { lot: StationLot; station: string; reason: string }): Unsettled {
	return { ...params, marked: [ownLine(params), ...noContentLines(params.station)] }
}

function packageBelow(): Unsettled {
	const files = ['packages/x/src/a.test.ts', 'packages/x/src/b.test.ts']
	const { lot, station } = startedOverPackage({ station: 'implementer', files })
	return ownUnsettled({ lot, station, reason: BELOW })
}

/** A test file, which the writer may write: under a nested package no kind is read. */
function setupBelow(): Unsettled {
	const lot = anchoredLot()
	write({ lot, file: 'packages/x/package.json', text: '{ "name": "x", "type": "module" }\n' })
	start({ lot, station: 'test-writer' })
	write({ lot, file: 'packages/x/test/setup.ts', text: 'export const ready = true\n' })
	return ownUnsettled({ lot, station: 'test-writer', reason: BELOW })
}

/** A reviewer's own committed edit, a test-writer started after it. */
function reviewerCommitted(): Unsettled {
	const lot = anchoredLot()
	start({ lot, station: 'reviewer' })
	write({ lot, file: 'src/a.ts', text: REAL })
	commit(lot)
	start({ lot, station: 'test-writer' })
	return ownUnsettled({ lot, station: 'reviewer', reason: `${CLOSED}src/a.ts` })
}

/** Main merged between the reviewer's start and the next start: nobody's to undo. */
function mergedBetween(): Unsettled {
	const lot = anchoredLot()
	start({ lot, station: 'reviewer' })
	commitOnBranch({ lot, branch: 'main-moved', file: 'src/m.ts', text: REAL })
	git({ root: lot.worktree, args: ['merge', '-q', '--no-ff', '-m', 'merge', 'main-moved'] })
	start({ lot, station: 'test-writer' })
	return ownUnsettled({ lot, station: 'reviewer', reason: `${CLOSED}src/m.ts` })
}

function sixClosed(): Unsettled {
	const lot = anchoredLot()
	start({ lot, station: 'reviewer' })
	for (const number of [1, 2, 3, 4, 5, 6]) write({ lot, file: `src/c${number}.ts`, text: REAL })
	start({ lot, station: 'test-writer' })
	const shown = 'src/c1.ts, src/c2.ts, src/c3.ts, src/c4.ts, src/c5.ts, and 1 more'
	return ownUnsettled({ lot, station: 'reviewer', reason: `${CLOSED}${shown}` })
}

const unsettled: [string, () => Unsettled][] = [
	['E8b reviewer committed an edit', reviewerCommitted],
	['E12 a package below the top', packageBelow],
	['E19 writer, a setup file below', setupBelow],
	['E16 a merge between stations', mergedBetween],
	['E17 six closed files', sixClosed],
	['E7 implementer, no start tree', noTreeStart],
	['E7c older last end, no start tree', olderCli],
	['E7d a damaged line', damagedLine],
	['E8e the last end tree is lost', tailLost],
]

describe(
	'lot station end: files the station may not write',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(refused)('%s', (_name, given) => {
			const { lot, station, output, more } = given()

			expect(endOf({ lot, station, more })).toEqual({
				exitCode: 2,
				output,
				written: 0,
			})
		})

		it.each(passing)('%s', async (_name, given) => {
			const { lot, station } = await given()

			expect(goneOnOf({ lot, station })).toEqual(SILENT_END)
		})

		it.each(passingReviews)('%s', async (_name, given) => {
			const { lot, station } = await given()

			expect(goneOnOf({ lot, station })).toEqual({
				...SILENT_END,
				marked: noContentLines(station),
			})
		})

		it.each(unsettled)('%s', (_name, given) => {
			const { lot, station, marked, reason } = given()

			expect(goneOnOf({ lot, station })).toEqual({
				exitCode: 0,
				marked,
				written: 1,
				unchecked: reason,
			})
		})

		it('E15 the route names the later tree', () => {
			const lot = anchoredLot()
			const station = 'reviewer'
			const tree = start({ lot, station })
			start({ lot, station: 'fixer' })
			write({ lot, file: 'src/a.ts', text: 'export const a = 3\n' })
			const routeTree = ended({ lot, station: 'fixer' })
			write({ lot, file: 'src/a.ts', text: REAL })
			const route = REVIEW_ROUTE
			const output = refusalOf({ lot, station, tree, routeTree, route, ...realProduction })
			function followedRoute() {
				const text = git({ root: lot.worktree, args: ['show', `${routeTree}:./src/a.ts`] })
				write({ lot, file: 'src/a.ts', text })
				return goneOnOf({ lot, station })
			}

			expect({ refused: endOf({ lot, station }), followed: followedRoute() }).toEqual({
				refused: { exitCode: 2, output, written: 0 },
				followed: { ...SILENT_END, marked: noContentLines(station) },
			})
		})

		it('E7b the start tree unreadable', () => {
			const lot = anchoredLot()
			write({ lot, file: 'src/a.ts', text: 'export const a = 3\n' })
			const tree = start({ lot, station: 'implementer' })
			write({ lot, file: 'src/a.ts', text: REAL })
			chmodSync(looseObjectOf({ root: lot.worktree, revision: `${tree}:src` }), 0)
			const head = `^lot station: whether the implementer station of ${lot.name} wrote only what it may is not known: `

			expect(endOf({ lot, station: 'implementer' })).toEqual({
				exitCode: 2,
				output: expect.stringMatching(
					new RegExp(
						`${head}[\\s\\S]*Permission denied[\\s\\S]*\\n${UNREAD_ROUTE}\\n${PERMISSION_LINE}$`,
					),
				),
				written: 0,
			})
		})

		it('a damaged start subtree nothing holds, the station check refuses with the move line', () => {
			const lot = anchoredLot()
			const root = lot.worktree
			write({ lot, file: 'src/a.ts', text: 'export const a = 3\n' })
			const tree = start({ lot, station: 'implementer' })
			write({ lot, file: 'src/a.ts', text: REAL })
			const id = damageObject({ root, revision: `${tree}:src` })

			const ended = endOf({ lot, station: 'implementer' })

			const lines = ended.output.split('\n')
			expect({
				exitCode: ended.exitCode,
				head: lines[0],
				routes: lines.slice(1),
				written: ended.written,
			}).toEqual({
				exitCode: 2,
				head: expect.stringMatching(
					new RegExp(
						`^lot station: whether the implementer station of ${lot.name} wrote only what it may is not known: [\\s\\S]*corrupt`,
					),
				),
				routes: [UNREAD_ROUTE, moveLineOf({ root, id })],
				written: 0,
			})
		})

		// guard: green at the base too
		it('the runner attestation comes first', () => {
			const lot = anchoredLot()
			start({ lot, station: 'test-reviewer' })
			const words = ['end', 'test-reviewer', '--run', 'run-test-reviewer', '--verdict', 'approve']
			function call() {
				const answered = attestedStation({
					lot,
					words: [...words, '--session', 'another-session'],
					runner: attestationOf({ session: ATTESTED_SESSION }),
				})
				return { exitCode: answered.exitCode, output: answered.output }
			}
			const clean = call()
			write({ lot, file: 'src/a.ts', text: REAL })

			expect({ clean: clean.exitCode, edited: call() }).toEqual({
				clean: 2,
				edited: clean,
			})
		})

		it('E7 --json holds the printed lines', () => {
			const { lot, station, marked, reason } = noTreeStart()

			const answer = JSON.parse(endOf({ lot, station, more: ['--json'] }).output) as Record<
				string,
				unknown
			>

			expect({
				unchecked: answer.unchecked,
				uncheckedLines: answer.uncheckedLines,
			}).toEqual({
				unchecked: reason,
				uncheckedLines: marked,
			})
		})

		// guard: green at the base too
		it('a settled end adds no --json key', () => {
			const { lot, station } = stubsOnly()

			const answer = JSON.parse(endOf({ lot, station, more: ['--json'] }).output) as object

			expect(Object.keys(answer)).toEqual(['recorded', 'run', 'next'])
		})

		it('--json of a start holds its line', () => {
			const lot = anchoredLot()
			appendFileSync(lot.eventsFile, 'not an event\n')
			const line = `! lot station: not checked: whether test code or production changed after the last end, outside any station: ${DAMAGED}`

			const started = judgingStation({
				lot,
				words: ['start', 'test-writer', '--step', '1', '--json'],
			})
			const answer = JSON.parse(started.output) as Record<string, unknown>

			expect({
				unchecked: answer.unchecked,
				uncheckedLines: answer.uncheckedLines,
			}).toEqual({
				unchecked: DAMAGED,
				uncheckedLines: [line],
			})
		})

		it('help: the end refusal and uncheckedLines', () => {
			const notes = LOT_DEFINITION.entry.notes ?? []
			const stating = notes.filter((note) => note.includes('may not write')).join('\n')

			expect(stating).toContain('station end')
			expect(stating).toContain('generator')
			expect(notes.join('\n')).toContain('uncheckedLines')
			expect(notes.join('\n')).not.toContain('only when unchecked is')
		})
	},
)
