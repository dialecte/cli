/**
 * The cases of `lot station start` where the kind guard stays silent or another check answers first (ST-1): no end yet,
 * an end written before `stateTree`, a pruned tree, a git read that throws, a station with no kind, an ignored file, a
 * repeated `--event`, an open edit station; and the refusal through `--from <file.json>`, `--json` and a round's fixer.
 */
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { eventsOf, recordWalkUpTo, station } from '../../test/lot-station-workspace.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STATION_TREE_ANCHOR_STATION } from '../../test/station-tree-lot.constants.ts'
import { createStationTreeLot, rawEndLines, recordAnchorEnd } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { RUNNING_EDIT_REFUSAL } from '../lib/store/running-edit-refusal.constants.ts'
import {
	STATION_FILE_KIND_WORDS,
	STATION_KIND_LINES,
} from '../lib/store/station-kind-refusal.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { StationFileKind } from '../lib/store/station-kind-refusal.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const VERB = 'lot station'

type ListedFile = { kind: StationFileKind; file: string }

/** What the final start must answer. */
type Expected =
	| { answer: 'written' }
	| { answer: 'already' }
	| { answer: 'running' }
	| { answer: 'refused'; files: ListedFile[]; json?: boolean }

type Row = {
	name: string
	/** Makes the Given, then returns the start the row is about (run after the events are counted). */
	given: (lot: StationLot) => () => CommandResult
	station: string
	expected: Expected
}

function overwrite(params: { lot: StationLot; file: string; text: string }): void {
	writeFileSync(join(params.lot.worktree, params.file), params.text)
}

function modifyA(lot: StationLot): void {
	overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
}

/** A later end of the lot written without `stateTree` or `stateHash`, as an end of the pre-ST-1 cli is. */
function appendEndWithoutTree(params: { lot: StationLot }): void {
	const [end] = rawEndLines({ lot: params.lot }).slice(-1)
	const later: Record<string, unknown> = {
		...end,
		run: 'run-legacy',
		at: new Date(Date.now() + 60_000).toISOString(),
	}
	delete later.stateTree
	delete later.stateHash
	appendFileSync(params.lot.eventsFile, `${JSON.stringify(later)}\n`)
}

/** The refusal lines the verb prints when `files` are listed. */
function refusalLines(params: { lot: StationLot; station: string; files: ListedFile[] }): string[] {
	const { lot, files } = params
	const [end] = rawEndLines({ lot }).slice(-1)
	const values = { verb: VERB, station: params.station, lot: lot.name }
	return [
		fillMessage({
			template: STATION_KIND_LINES.head,
			values: { ...values, run: String(end?.run), at: String(end?.at) },
		}),
		...files.map((each) =>
			fillMessage({
				template: STATION_KIND_LINES.file,
				values: { kind: STATION_FILE_KIND_WORDS[each.kind], file: each.file },
			}),
		),
		fillMessage({
			template: STATION_KIND_LINES.route,
			values: { station: params.station, tree: String(end?.stateTree) },
		}),
	]
}

/** The running-edit line for the last start of the lot's events. */
function runningLine(params: { lot: StationLot }): string {
	const starts = eventsOf(params.lot).filter((event) => event.kind === 'station.start')
	const open = starts[starts.length - 1] as unknown as {
		station: string
		run: string
		at: string
	}
	return fillMessage({
		template: RUNNING_EDIT_REFUSAL,
		values: {
			verb: VERB,
			station: open.station,
			lot: params.lot.name,
			run: open.run,
			at: open.at,
		},
	})
}

/** A lot with a one-step brief at effort medium, whose worktree is a git repository. */
function createBriefTreeLot(): StationLot {
	const lot = createStationTreeLot()
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 1 })
	return lot
}

/**
 * The anchor end of the rows (a test-reviewer of step 1 through the verb), after the walk's records before it: a station
 * starts only as the walk's next. The run.
 */
function recordWalkedAnchorEnd(params: { lot: StationLot }): string {
	recordWalkUpTo({ lot: params.lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
	return recordAnchorEnd(params)
}

/** A test-writer run of step 1 through the verb, between the walk's records before and after it: the last end with a tree, the test review next. */
function recordWalkedTestWriterEnd(params: { lot: StationLot }): void {
	const { lot } = params
	recordWalkUpTo({ lot, station: 'test-writer', step: 1 })
	const started = station(lot, ['start', 'test-writer', '--step', '1'])
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const ended = station(lot, ['end', 'test-writer', '--run', run])
	if (ended.exitCode !== 0) throw new Error(`the test-writer end failed: ${ended.output}`)
	recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
}

/**
 * A reviewer run of round 1 through the verb that asks a fix, after the walk's records before it and snapshot 1: the
 * anchor end of the fixer rows.
 */
function reviewerRoundOne(params: { lot: StationLot }): void {
	const { lot } = params
	recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
	playMoves({ lot, moves: [{ snapshot: 1 }] })
	const started = station(lot, ['start', 'reviewer', '--round', '1'])
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const ended = station(lot, [
		'end',
		'reviewer',
		'--run',
		run,
		'--round',
		'1',
		'--verdict',
		'fix-then-repass',
	])
	if (ended.exitCode !== 0) throw new Error(`the reviewer end failed: ${ended.output}`)
}

const rows: Row[] = [
	{
		name: 'K13: no end in the lot, src/a.test.ts modified, test-writer start → written (a first station is not guarded)',
		given: (lot) => {
			overwrite({ lot, file: 'src/a.test.ts', text: 'export {}\n' })
			return () => station(lot, ['start', 'test-writer', '--step', '1'])
		},
		station: 'test-writer',
		expected: { answer: 'written' },
	},
	{
		name: 'K14: an end with a stateTree, then a last end written without one (the pre-ST-1 shape), src/a.ts modified, implementer start → written',
		given: (lot) => {
			recordWalkedAnchorEnd({ lot })
			appendEndWithoutTree({ lot })
			modifyA(lot)
			return () => station(lot, ['start', 'implementer', '--step', '1'])
		},
		station: 'implementer',
		expected: { answer: 'written' },
	},
	{
		name: 'K15: the end tree no longer in the repository (pruned), src/a.ts modified, implementer start → written',
		given: (lot) => {
			writeFiles({ root: lot.worktree, files: { 'src/b.ts': 'export const b = 2\n' } })
			recordWalkedAnchorEnd({ lot })
			git({ root: lot.worktree, args: ['prune', '--expire=now'] })
			modifyA(lot)
			return () => station(lot, ['start', 'implementer', '--step', '1'])
		},
		station: 'implementer',
		expected: { answer: 'written' },
	},
	{
		name: 'K16: src/a.ts modified after the end, test-reviewer start → written (a station with no kind)',
		given: (lot) => {
			recordWalkedTestWriterEnd({ lot })
			modifyA(lot)
			return () => station(lot, ['start', 'test-reviewer', '--step', '1'])
		},
		station: 'test-reviewer',
		expected: { answer: 'written' },
	},
	{
		name: 'K17: src/a.ts modified after the end, implementer start through --from <file.json> → refused, production src/a.ts',
		given: (lot) => {
			recordWalkedAnchorEnd({ lot })
			modifyA(lot)
			const file = join(lot.workspace.workspace, 'start.json')
			writeFileSync(file, JSON.stringify({ phase: 'start', station: 'implementer', step: 1 }))
			return () => station(lot, ['--from', file])
		},
		station: 'implementer',
		expected: {
			answer: 'refused',
			files: [{ kind: 'production', file: 'src/a.ts' }],
		},
	},
	{
		name: 'K18: a start with --event e1 after the end, src/a.ts modified, the same start again → answered already, nothing written',
		given: (lot) => {
			recordWalkedAnchorEnd({ lot })
			station(lot, ['start', 'implementer', '--step', '1', '--event', 'e1'])
			modifyA(lot)
			return () => station(lot, ['start', 'implementer', '--step', '1', '--event', 'e1'])
		},
		station: 'implementer',
		expected: { answer: 'already' },
	},
	{
		name: 'K19: an implementer station open after the end, a new src/b.test.ts, test-writer start → the running-edit line, not the kind lines',
		given: (lot) => {
			recordWalkedAnchorEnd({ lot })
			station(lot, ['start', 'implementer', '--step', '1'])
			writeFiles({
				root: lot.worktree,
				files: { 'src/b.test.ts': 'export {}\n' },
			})
			return () => station(lot, ['start', 'test-writer', '--step', '1'])
		},
		station: 'test-writer',
		expected: { answer: 'running' },
	},
	{
		name: 'K20: src/a.ts modified after the end, implementer start with --json → exit 2, error = the lines joined, next null',
		given: (lot) => {
			recordWalkedAnchorEnd({ lot })
			modifyA(lot)
			return () => station(lot, ['start', 'implementer', '--step', '1', '--json'])
		},
		station: 'implementer',
		expected: {
			answer: 'refused',
			files: [{ kind: 'production', file: 'src/a.ts' }],
			json: true,
		},
	},
	{
		name: 'K21: dist/x.js written after the end (ignored by .gitignore), implementer start → written',
		given: (lot) => {
			recordWalkedAnchorEnd({ lot })
			writeFiles({ root: lot.worktree, files: { 'dist/x.js': 'export {}\n' } })
			return () => station(lot, ['start', 'implementer', '--step', '1'])
		},
		station: 'implementer',
		expected: { answer: 'written' },
	},
	{
		name: 'K24: src/a.ts modified, then git checkout --orphan (HEAD unborn): the guard reads git and throws → implementer start written',
		given: (lot) => {
			recordWalkedAnchorEnd({ lot })
			modifyA(lot)
			git({
				root: lot.worktree,
				args: ['checkout', '-q', '--orphan', 'other'],
			})
			return () => station(lot, ['start', 'implementer', '--step', '1'])
		},
		station: 'implementer',
		expected: { answer: 'written' },
	},
]

const roundRows: Row[] = [
	{
		name: "K22: round 1's reviewer end after snapshot 1, a new src/b.test.ts, fixer --round 1 start → refused, test src/b.test.ts",
		given: (lot) => {
			reviewerRoundOne({ lot })
			writeFiles({
				root: lot.worktree,
				files: { 'src/b.test.ts': 'export {}\n' },
			})
			return () => station(lot, ['start', 'fixer', '--round', '1'])
		},
		station: 'fixer',
		expected: {
			answer: 'refused',
			files: [{ kind: 'test', file: 'src/b.test.ts' }],
		},
	},
	{
		name: 'K23: as K22, with src/a.ts modified too, fixer --round 1 start → refused, production src/a.ts then test src/b.test.ts',
		given: (lot) => {
			reviewerRoundOne({ lot })
			modifyA(lot)
			writeFiles({
				root: lot.worktree,
				files: { 'src/b.test.ts': 'export {}\n' },
			})
			return () => station(lot, ['start', 'fixer', '--round', '1'])
		},
		station: 'fixer',
		expected: {
			answer: 'refused',
			files: [
				{ kind: 'production', file: 'src/a.ts' },
				{ kind: 'test', file: 'src/b.test.ts' },
			],
		},
	},
]

/** What the final start answered, as the facts a row compares. */
function outcomeOf(params: {
	lot: StationLot
	expected: Expected
	station: string
	answered: CommandResult
	written: number
}): unknown {
	const { expected, answered, written } = params
	if (expected.answer === 'written') return { exitCode: answered.exitCode, written }
	if (expected.answer === 'already') return { exitCode: answered.exitCode, written }
	if (expected.answer === 'running')
		return { exitCode: answered.exitCode, output: answered.output, written }
	return expected.json === true
		? {
				exitCode: answered.exitCode,
				json: JSON.parse(answered.output),
				written,
			}
		: { exitCode: answered.exitCode, output: answered.output, written }
}

/** What each answer must be. */
function expectedOf(params: { lot: StationLot; expected: Expected; station: string }): unknown {
	const { lot, expected } = params
	if (expected.answer === 'written') return { exitCode: 0, written: 1 }
	if (expected.answer === 'already') return { exitCode: 0, written: 0 }
	if (expected.answer === 'running')
		return { exitCode: 2, output: runningLine({ lot }), written: 0 }
	const lines = refusalLines({
		lot,
		station: params.station,
		files: expected.files,
	})
	return expected.json === true
		? {
				exitCode: 2,
				json: {
					schema: 1,
					error: lines
						.map((line) => line.trim())
						.filter((line) => line !== '')
						.join('; '),
					next: null,
				},
				written: 0,
			}
		: { exitCode: 2, output: lines.join('\n'), written: 0 }
}

function runRow(params: { row: Row; lot: StationLot }): void {
	const { row, lot } = params
	const start = row.given(lot)
	const before = eventsOf(lot).length
	const answered = start()
	const written = eventsOf(lot).length - before
	expect(
		outcomeOf({
			lot,
			expected: row.expected,
			station: row.station,
			answered,
			written,
		}),
	).toEqual(expectedOf({ lot, expected: row.expected, station: row.station }))
}

describe(
	'lot station start: where the kind guard is silent or another answer comes first (ST-1)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(rows)('$name', (row) => {
			runRow({ row, lot: createStationTreeLot() })
		})

		it.each(roundRows)('$name', (row) => {
			runRow({ row, lot: createBriefTreeLot() })
		})
	},
)
