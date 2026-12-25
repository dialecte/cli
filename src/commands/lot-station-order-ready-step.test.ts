/**
 * `lot station start` of a later step while the walk asks the step-level `tdd-green` of step 1 (STP-1 D7, rows A-26a..f
 * and A-27a..d): the later start is the one the walk would name for the waiting step. A start the walk does not name is
 * refused (exit 2, nothing written), the line naming the waiting step and the command the walk prints for it (a test
 * writer's line adds the red); the named start is admitted at once. Each case is one prefix of its script: the lot's
 * story played, then every stage run in order, each one's exit, writes and answer asserted (the walk read is a stage).
 */
import { appendLotEvents, stationAt } from '../../test/lot-report-workspace.ts'
import { createStationLot, eventsOf } from '../../test/lot-station-workspace.ts'
import {
	checkMove,
	clockOf,
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLotStateInput, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { readStationNext } from '../lib/store/station-records.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { Move } from '../../test/station-records-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A row as an each-case: its whole name as the title (vitest cuts a long `$name` field), then the row. */
function titled<Case extends { name: string }>(row: Case): [string, Case] {
	return [row.name, row]
}

/** What a stage answers: a call's exit, writes and refusal ending, a played check, or the walk's next. */
type Outcome = Record<string, unknown>

/** One stage of a script: what is done, and what it answers. */
type Stage = {
	action:
		| { kind: 'call'; words: string[] }
		| { kind: 'check'; check: string; exit: number }
		| { kind: 'read' }
	expected: Outcome
}

/** A station call run as given, answered with the verb's exit 0, one event written, the start marked ordered. */
function started(call: string): Stage {
	const expected = { call, exitCode: 0, written: 1, ordered: true }
	return { action: { kind: 'call', words: call.split(' ') }, expected }
}

/** A station end run as given, answered with exit 0 and one event written. */
function ended(call: string): Stage {
	return {
		action: { kind: 'call', words: call.split(' ') },
		expected: { call, exitCode: 0, written: 1 },
	}
}

/** A station start the order refuses: exit 2, nothing written, the whole line (the lot named `<lot>`): head + tail. */
function refused(params: { call: string; head: string; tail: string }): Stage {
	const { call } = params
	return {
		action: { kind: 'call', words: call.split(' ') },
		expected: { call, exitCode: 2, written: 0, line: params.head + params.tail },
	}
}

/** A check of the worktree played into the events (`tdd red` or a whole `tdd green`) at its exit. */
function played(params: { check: string; exit: number }): Stage {
	const { check, exit } = params
	return {
		action: { kind: 'check', check, exit },
		expected: { played: check, exit },
	}
}

/** The walk's next read, as the fields it names. */
function reads(next: Outcome): Stage {
	return { action: { kind: 'read' }, expected: { next } }
}

/** The walk's next, the fields it names (a `check` or a `station`), with the why it gives. */
function nextOf(params: { check?: string; station?: string; step: number; why: string }): Outcome {
	const { check = null, station = null, step, why } = params
	return { kind: check === null ? 'station' : 'check', station, check, step, round: null, why }
}

/** The tests of `step` written and red proved, no test review. */
function written(step: number): Move[] {
	return [{ station: 'test-writer', step }, { check: 'tdd-red' }]
}

/** The tests of `step` written, red proved, approved. */
function approved(step: number): Move[] {
	return [...written(step), { station: 'test-reviewer', step, verdict: 'approve' }]
}

/** The lot's walk's next as the fields a stage compares. */
function walkOf(lot: StationLot): Outcome {
	const input = readLotStateInput({
		lotFolder: lot.lotFolder,
		registry: registryOfLotFolder(lot.lotFolder),
	})
	if (input === undefined) throw new Error(`no lot at ${lot.lotFolder}`)
	const next = readStationNext({ lotFolder: lot.lotFolder, input })?.next
	if (next === undefined) throw new Error('the walk has no next')
	const { kind, station, check, step, round, why } = next
	return { kind, station, check, step, round, why }
}

/** The whole output of a refusal, the lot named `<lot>`. */
function lineOf(params: { lot: StationLot; output: string }): string {
	return params.output.replaceAll(params.lot.name, '<lot>')
}

/** One call run at `second` of the test day: its exit, its writes, the start's ordered mark, a refusal's whole line. */
function callOutcomeOf(params: { lot: StationLot; words: string[]; second: number }): Outcome {
	const { lot, words } = params
	const before = eventsOf(lot).length
	const result = stationAt({ lot, clock: clockOf(params.second), words })
	const writes = eventsOf(lot).slice(before)
	return {
		call: words.join(' '),
		exitCode: result.exitCode,
		written: writes.length,
		ordered: Reflect.get(writes.at(0) ?? {}, 'ordered'),
		line: result.exitCode === 0 ? undefined : lineOf({ lot, output: result.output }),
	}
}

/** Runs every stage in order on the lot, two seconds of the test day apart, and answers each one's outcome. */
function runStages(params: { lot: StationLot; stages: Stage[] }): Outcome[] {
	const { lot } = params
	return params.stages.map(function runStage({ action }, index) {
		const second = 1000 + 2 * index
		if (action.kind === 'read') return { next: walkOf(lot) }
		if (action.kind === 'call') return callOutcomeOf({ lot, words: action.words, second })
		const { check, exit } = action
		appendLotEvents({
			lot,
			events: checkMove({ lot, check, exit, start: second, end: second + 1 }),
		})
		return { played: check, exit }
	})
}

/** A working lot of effort medium with `stepCount` steps, its story played. */
function lotOf(params: { stepCount: number; moves: Move[] }): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: params.stepCount })
	playMoves({ lot, moves: params.moves })
	return lot
}

/** B3a: step 1 implemented and its whole green failed; step 2 written and red-proven, not reviewed; step 3 approved. */
const B3A_MOVES: Move[] = [
	...approved(1),
	...written(2),
	...approved(3),
	{ station: 'implementer', step: 1 },
	{ check: 'tdd-green', exit: 1 },
]

/** B3b: step 1 implemented and its whole green failed; steps 2 and 4 approved; step 3 never written. */
const B3B_MOVES: Move[] = [
	...approved(1),
	...approved(2),
	...approved(4),
	{ station: 'implementer', step: 1 },
	{ check: 'tdd-green', exit: 1 },
]

const GREEN_1 = nextOf({
	check: 'tdd-green',
	step: 1,
	why: 'implementer step 1 ended, claim unchecked',
})
const GREEN_2 = nextOf({
	check: 'tdd-green',
	step: 2,
	why: 'implementer step 2 ended, claim unchecked',
})
const GREEN_3 = nextOf({
	check: 'tdd-green',
	step: 3,
	why: 'implementer step 3 ended, claim unchecked',
})

/** The refusal's first part while the walk asks the green of step 1, and of step 2. */
const HEAD_1 =
	"lot station: refused: <lot>'s next check is tdd-green (step 1): implementer step 1 ended, claim unchecked; run it first: dialecte tdd green; "
const HEAD_2 =
	"lot station: refused: <lot>'s next check is tdd-green (step 2): implementer step 2 ended, claim unchecked; run it first: dialecte tdd green; "

const START = 'dialecte lot station <lot> start'
const THEN_RED = 'then dialecte tdd red before any other station'

/** A-26: B3a, the later start admitted only as the walk names it for the waiting step 2. */
const B3A_SCRIPT: Stage[] = [
	reads(GREEN_1),
	refused({
		call: 'start implementer --step 2',
		head: HEAD_1,
		tail: `implementer --step 2 waits for step 2, not done yet: ${START} test-reviewer --step 2`,
	}),
	refused({
		call: 'start implementer --step 3',
		head: HEAD_1,
		tail: `implementer --step 3 waits for step 2, not done yet: ${START} test-reviewer --step 2`,
	}),
	started('start test-reviewer --step 2'),
	ended('end test-reviewer --run {run} --verdict approve'),
	reads(GREEN_1),
	refused({
		call: 'start implementer --step 3',
		head: HEAD_1,
		tail: `implementer --step 3 waits for step 2, not done yet: ${START} implementer --step 2`,
	}),
	started('start implementer --step 2'),
	ended('end implementer --run {run}'),
	reads(GREEN_2),
	played({ check: 'tdd-green', exit: 0 }),
	reads(
		nextOf({ station: 'implementer', step: 3, why: 'step 3: tests approved, not implemented' }),
	),
]

/** A-27a..c: B3b, the waiting step 3 has no test: its writer, then the red, are named; no implementer is hinted. */
const B3B_SCRIPT: Stage[] = [
	reads(GREEN_1),
	refused({
		call: 'start implementer --step 4',
		head: HEAD_1,
		tail: `implementer --step 4 waits for step 2, not done yet: ${START} implementer --step 2`,
	}),
	started('start implementer --step 2'),
	ended('end implementer --run {run}'),
	refused({
		call: 'start implementer --step 3',
		head: HEAD_2,
		tail: `implementer --step 3 waits for step 3, not done yet: ${START} test-writer --step 3, ${THEN_RED}`,
	}),
	refused({
		call: 'start implementer --step 4',
		head: HEAD_2,
		tail: `implementer --step 4 waits for step 3, not done yet: ${START} test-writer --step 3, ${THEN_RED}`,
	}),
]

/** A-27d: B3b's script, then the lane follows the printed route to the end of the steps, refused starts included. */
const B3B_ROUTE_SCRIPT: Stage[] = [
	...B3B_SCRIPT,
	started('start test-writer --step 3'),
	ended('end test-writer --run {run}'),
	played({ check: 'tdd-red', exit: 0 }),
	reads(
		nextOf({
			station: 'implementer',
			step: 1,
			why: 'implementer step 1 ended, claim unchecked; the implementer start after it closed its window',
		}),
	),
	started('start implementer --step 1'),
	ended('end implementer --run {run}'),
	reads(GREEN_1),
	played({ check: 'tdd-green', exit: 1 }),
	reads(GREEN_1),
	refused({
		call: 'start implementer --step 4',
		head: HEAD_1,
		tail: `implementer --step 4 waits for step 2, not done yet: ${START} implementer --step 2`,
	}),
	started('start implementer --step 2'),
	ended('end implementer --run {run}'),
	reads(GREEN_2),
	refused({
		call: 'start implementer --step 4',
		head: HEAD_2,
		tail: `implementer --step 4 waits for step 3, not done yet: ${START} test-reviewer --step 3`,
	}),
	started('start test-reviewer --step 3'),
	ended('end test-reviewer --run {run} --verdict approve'),
	reads(GREEN_2),
	refused({
		call: 'start implementer --step 4',
		head: HEAD_2,
		tail: `implementer --step 4 waits for step 3, not done yet: ${START} implementer --step 3`,
	}),
	started('start implementer --step 3'),
	ended('end implementer --run {run}'),
	reads(GREEN_3),
	started('start implementer --step 4'),
	ended('end implementer --run {run}'),
	played({ check: 'tdd-green', exit: 0 }),
	reads({
		kind: 'snapshot',
		station: null,
		check: null,
		step: null,
		round: 1,
		why: 'round 1 not snapshot',
	}),
]

/** What a stage is expected to answer. */
function expectedOf(stage: Stage): Outcome {
	return stage.expected
}

type Row = { name: string; stepCount: number; moves: Move[]; stages: Stage[] }

const READY_ROWS: readonly Row[] = Object.freeze([
	{
		name: 'A-26a: step 1 claim failed, step 2 written not reviewed, start implementer --step 2 then --step 3 -> both refused waiting for step 2, test-reviewer --step 2 named',
		stepCount: 3,
		moves: B3A_MOVES,
		stages: B3A_SCRIPT.slice(0, 3),
	},
	{
		name: 'A-26b: after A-26a, start and end test-reviewer --step 2 approve -> both accepted, the walk still asks check tdd-green step 1',
		stepCount: 3,
		moves: B3A_MOVES,
		stages: B3A_SCRIPT.slice(0, 6),
	},
	{
		name: 'A-26c: after A-26b, start implementer --step 3 -> refused waiting for step 2, implementer --step 2 named',
		stepCount: 3,
		moves: B3A_MOVES,
		stages: B3A_SCRIPT.slice(0, 7),
	},
	{
		name: 'A-26d: after A-26c, start implementer --step 2 -> accepted, written once, marked ordered',
		stepCount: 3,
		moves: B3A_MOVES,
		stages: B3A_SCRIPT.slice(0, 8),
	},
	{
		name: 'A-26e: after A-26d, end implementer --step 2 -> accepted, the walk asks check tdd-green step 2, claim unchecked',
		stepCount: 3,
		moves: B3A_MOVES,
		stages: B3A_SCRIPT.slice(0, 10),
	},
	{
		name: 'A-26f: after A-26e, a passing whole green -> steps 1 and 2 done, the walk names implementer step 3',
		stepCount: 3,
		moves: B3A_MOVES,
		stages: B3A_SCRIPT.slice(0, 12),
	},
	{
		name: 'A-27a: step 3 unwritten, step 1 claim failed, start implementer --step 4 -> refused waiting for step 2, implementer --step 2 named',
		stepCount: 4,
		moves: B3B_MOVES,
		stages: B3B_SCRIPT.slice(0, 2),
	},
	{
		name: 'A-27b: after A-27a, implementer step 2 started and ended, start implementer --step 3 -> refused waiting for step 3, test-writer --step 3 then tdd red named',
		stepCount: 4,
		moves: B3B_MOVES,
		stages: B3B_SCRIPT.slice(0, 5),
	},
	{
		name: 'A-27c: after A-27b, start implementer --step 4 -> refused waiting for step 3, test-writer --step 3 then tdd red named',
		stepCount: 4,
		moves: B3B_MOVES,
		stages: B3B_SCRIPT,
	},
	{
		name: 'A-27d: after A-27c, following the printed route (test-writer 3, tdd red, then each station named) -> every call accepted, steps 1-4 done, the snapshot of round 1 next',
		stepCount: 4,
		moves: B3B_MOVES,
		stages: B3B_ROUTE_SCRIPT,
	},
])

describe(
	'lot station start: a later step start is the one the walk names for the waiting step (STP-1 D7)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(READY_ROWS.map(titled))('%s', (_title, row) => {
			const lot = lotOf({ stepCount: row.stepCount, moves: row.moves })

			const outcomes = runStages({ lot, stages: row.stages })

			expect(outcomes).toEqual(row.stages.map(expectedOf))
		})
	},
)
