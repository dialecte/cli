/**
 * `nextStation` over a superseded round (WRD-1 design D2, rows W1-W8): the walk starts its round loop at the highest
 * round a completed reviewer reviewed, and skips an unreviewed round below the highest snapshot round, so it never
 * asks a round the start check refuses. Pure rows over `walkRecords` (a CI-first lot of one step, effort high: cap 3);
 * every expectation is a fact of the walk (kind, station, check, round).
 */
import { GIVEN_TIME } from '../../../test/reopen-lot.constants.ts'
import { walkRecords } from '../../../test/reopen-lot.ts'
import { nextStation } from './next-station.ts'

import { describe, expect, it } from 'vitest'

import type { WalkMove, WalkRecordsParams } from '../../../test/reopen-lot.types.ts'
import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationRecords, StationVerdict, TimelineEntry } from './next-station.types.ts'

type Row = {
	title: string
	records: Partial<StationRecords> & { moves: WalkMove[] }
	expected: Partial<LotStatusStation>
}

/** Step 1 done: its test, red, reviewed, its production and its claim, a whole green. */
const STEP_ONE: WalkMove[] = [
	{ station: 'test-writer', step: 1 },
	{ check: 'tdd-red' },
	{ station: 'test-reviewer', step: 1, verdict: 'approve' },
	{ station: 'implementer', step: 1 },
	{ check: 'tdd-green' },
]

/** A round snapshot and reviewed `fix-then-repass`, its fixer ended and its claim checked by a whole `tdd green`. */
function fixedRound(round: number): WalkMove[] {
	return [
		{ snapshot: round },
		{ station: 'reviewer', round, verdict: 'fix-then-repass' },
		{ station: 'fixer', round, verdict: 'fixed' },
		{ check: 'tdd-green' },
	]
}

/** A round snapshot and approved by its reviewer. */
function approvedRound(round: number): WalkMove[] {
	return [{ snapshot: round }, { station: 'reviewer', round, verdict: 'approve' }]
}

/**
 * The superseded rounds: round 1 reviewed `back` (a passed round) and fixed, round 2 reviewed `fix-then-repass` and fixed
 * by no fixer, rounds 3 to 5 approved (4 and 5 by go-ahead rows).
 */
const SUPERSEDED_ROUNDS: WalkMove[] = [
	...STEP_ONE,
	{ snapshot: 1 },
	{ station: 'reviewer', round: 1, verdict: 'back' },
	{ station: 'fixer', round: 1, verdict: 'fixed' },
	{ check: 'tdd-green' },
	{ snapshot: 2 },
	{ station: 'reviewer', round: 2, verdict: 'fix-then-repass' },
	...approvedRound(3),
	...approvedRound(4),
	...approvedRound(5),
]

/** The closing rows of a CI-first lot whose fast gate follows the last edit: the independent review. */
const INDEPENDENT_REVIEW: Partial<LotStatusStation> = {
	kind: 'station',
	station: 'independent-reviewer',
	round: null,
}

const ROWS: Row[] = [
	{
		title:
			'W1: round 2 asked a fix no fixer ran, rounds 3-5 approved -> the closing rows, not fixer round 2',
		records: { moves: SUPERSEDED_ROUNDS, beyondCap: [4, 5] },
		expected: INDEPENDENT_REVIEW,
	},
	{
		title: 'W2: the same rounds reopened at round 6, no snapshot 6 -> the snapshot of round 6',
		records: { moves: SUPERSEDED_ROUNDS, beyondCap: [4, 5, 6], reopenRounds: [6] },
		expected: { kind: 'snapshot', station: null, round: 6 },
	},
	{
		title:
			'W3 guard: round 2 asked a fix, no fixer, snapshot 3 taken and not reviewed -> fixer round 2 (the highest reviewed round)',
		records: {
			moves: [
				...STEP_ONE,
				...fixedRound(1),
				{ snapshot: 2 },
				{ station: 'reviewer', round: 2, verdict: 'fix-then-repass' },
				{ snapshot: 3 },
			],
		},
		expected: { kind: 'station', station: 'fixer', round: 2 },
	},
	{
		title: 'W4 guard: round 1 asked a fix, no fixer, no later round -> fixer round 1',
		records: {
			moves: [
				...STEP_ONE,
				{ snapshot: 1 },
				{ station: 'reviewer', round: 1, verdict: 'fix-then-repass' },
			],
		},
		expected: { kind: 'station', station: 'fixer', round: 1 },
	},
	{
		title:
			'W5 guard: rounds 1-2 fixed, the reviewer of round 3 failed -> the reviewer of round 3 again',
		records: {
			moves: [
				...STEP_ONE,
				...fixedRound(1),
				...fixedRound(2),
				{ snapshot: 3 },
				{ station: 'reviewer', round: 3, verdict: 'failed' },
			],
		},
		expected: { kind: 'station', station: 'reviewer', round: 3 },
	},
	{
		title:
			'W6 guard: round 1 fixed and its claim checked, round 2 approved -> the closing rows, as today',
		records: { moves: [...STEP_ONE, ...fixedRound(1), ...approvedRound(2)] },
		expected: INDEPENDENT_REVIEW,
	},
	{
		title:
			'W7: rounds 1-2 fixed, snapshots 3 and 4 taken, no reviewer of round 3 -> the reviewer of round 4 (round 3 is below the highest snapshot)',
		records: {
			moves: [...STEP_ONE, ...fixedRound(1), ...fixedRound(2), { snapshot: 3 }, { snapshot: 4 }],
			beyondCap: [4],
		},
		expected: { kind: 'station', station: 'reviewer', round: 4 },
	},
	{
		title:
			'W7b: rounds 1-2 fixed, the reviewer of round 3 failed, snapshot 4 taken -> the reviewer of round 4 (round 3 has no completed reviewer and is below the highest snapshot)',
		records: {
			moves: [
				...STEP_ONE,
				...fixedRound(1),
				...fixedRound(2),
				{ snapshot: 3 },
				{ station: 'reviewer', round: 3, verdict: 'failed' },
				{ snapshot: 4 },
			],
			beyondCap: [4],
		},
		expected: { kind: 'station', station: 'reviewer', round: 4 },
	},
	{
		title:
			'W8: round 1 approved, round 2 snapshot and reviewed fix-then-repass, no fixer -> fixer round 2 (today: the closing rows)',
		records: {
			moves: [
				...STEP_ONE,
				...approvedRound(1),
				{ snapshot: 2 },
				{ station: 'reviewer', round: 2, verdict: 'fix-then-repass' },
			],
		},
		expected: { kind: 'station', station: 'fixer', round: 2 },
	},
]

/** A row of a round station with two ends in a round (RRV-1 design D2, rows R1-R9): raw timeline entries. */
type TwoEndRow = {
	title: string
	records: WalkRecordsParams
	expected: Pick<LotStatusStation, 'kind' | 'station' | 'check' | 'round'>
}

/** The timeline `moves` give (their runs are `run-<index>`), for a row that goes on with raw entries. */
function timelineOfMoves(moves: WalkMove[]): TimelineEntry[] {
	return walkRecords({ moves }).timeline
}

/** A start of a round station's run. */
function startOf(params: { run: string; station: string; round: number }): TimelineEntry {
	return { kind: 'station.start', ...params, at: GIVEN_TIME }
}

/** An end of a round station's run. */
function endOf(params: {
	run: string
	station: string
	round: number
	verdict: StationVerdict
}): TimelineEntry {
	return { kind: 'station.end', ...params }
}

/** A round station's run, started then ended. */
function runOf(params: {
	station: string
	round: number
	verdict: StationVerdict
}): TimelineEntry[] {
	const run = `${params.station}-${params.round}-${params.verdict}`
	return [startOf({ run, ...params }), endOf({ run, ...params })]
}

/** An end recorded alone: its run is its own id, no start of it (`lot station end` with no open start). */
function aloneOf(params: {
	station: string
	round: number
	verdict: StationVerdict
}): TimelineEntry {
	return endOf({ run: `${params.station}-${params.round}-alone`, ...params })
}

/** Parallel starts of a round station: both starts, then the first run's end, then the second's. */
function parallelOf(params: {
	station: string
	round: number
	first: StationVerdict
	second: StationVerdict
}): TimelineEntry[] {
	const { station, round } = params
	const [first, second] = [`${station}-${round}-a`, `${station}-${round}-b`]
	return [
		startOf({ run: first, station, round }),
		startOf({ run: second, station, round }),
		endOf({ run: first, station, round, verdict: params.first }),
		endOf({ run: second, station, round, verdict: params.second }),
	]
}

/** Step 1 done and round 1 snapshot: round 1 is the top round. */
const TOP_ROUND_ONE: TimelineEntry[] = timelineOfMoves([...STEP_ONE, { snapshot: 1 }])

/** Round 1 reviewed `fix-then-repass`, a fixer run `disagreed`, then a fixer end recorded alone `failed`. */
const DISAGREED_THEN_FAILED: TimelineEntry[] = [
	...TOP_ROUND_ONE,
	...runOf({ station: 'reviewer', round: 1, verdict: 'fix-then-repass' }),
	...runOf({ station: 'fixer', round: 1, verdict: 'disagreed' }),
	aloneOf({ station: 'fixer', round: 1, verdict: 'failed' }),
]

/** Round 1 approved and round 2 snapshot, the step's claim (a whole `tdd green`) after the last edit, reopened at round 2. */
const REOPENED_AT_TWO: TimelineEntry[] = timelineOfMoves([
	...STEP_ONE,
	...approvedRound(1),
	{ snapshot: 2 },
])

const TWO_END_ROWS: TwoEndRow[] = [
	{
		title:
			'R1: the top round, parallel reviewer starts, one ends fix-then-repass, then the other failed -> fixer round 1',
		records: {
			timeline: [
				...TOP_ROUND_ONE,
				...parallelOf({
					station: 'reviewer',
					round: 1,
					first: 'fix-then-repass',
					second: 'failed',
				}),
			],
		},
		expected: { kind: 'station', station: 'fixer', check: null, round: 1 },
	},
	{
		title:
			'R2: round 1 fixer run fixed, then a fixer end recorded alone failed, no claim check -> the snapshot of round 2 (the failed end closed the claim window)',
		records: {
			timeline: [
				...TOP_ROUND_ONE,
				...runOf({ station: 'reviewer', round: 1, verdict: 'fix-then-repass' }),
				...runOf({ station: 'fixer', round: 1, verdict: 'fixed' }),
				aloneOf({ station: 'fixer', round: 1, verdict: 'failed' }),
			],
		},
		expected: { kind: 'snapshot', station: null, check: null, round: 2 },
	},
	{
		title:
			'R3: round 1 fixer run disagreed, then a fixer end recorded alone failed -> adjudicator round 1',
		records: { timeline: DISAGREED_THEN_FAILED },
		expected: { kind: 'station', station: 'adjudicator', check: null, round: 1 },
	},
	{
		title:
			'R4: R3, then parallel adjudicator starts, one ends answered, then the other failed, no claim check -> the claim check of round 1 (a whole tdd green)',
		records: {
			timeline: [
				...DISAGREED_THEN_FAILED,
				...parallelOf({ station: 'adjudicator', round: 1, first: 'answered', second: 'failed' }),
			],
		},
		expected: { kind: 'check', station: null, check: 'tdd-green', round: 1 },
	},
	{
		title:
			'R5: rounds 1-2 fixed, parallel reviewer 3 starts, one fix-then-repass, then the other failed, snapshot 4 with its go-ahead -> fixer round 3 (not the reviewer of round 4)',
		records: {
			timeline: [
				...timelineOfMoves([...STEP_ONE, ...fixedRound(1), ...fixedRound(2), { snapshot: 3 }]),
				...parallelOf({
					station: 'reviewer',
					round: 3,
					first: 'fix-then-repass',
					second: 'failed',
				}),
				{ kind: 'snapshot', round: 4 },
			],
			beyondCap: [4],
		},
		expected: { kind: 'station', station: 'fixer', check: null, round: 3 },
	},
	{
		title:
			'R6 guard: the top round, a reviewer run failed, then one fix-then-repass -> fixer round 1, as today',
		records: {
			timeline: [
				...TOP_ROUND_ONE,
				...runOf({ station: 'reviewer', round: 1, verdict: 'failed' }),
				...runOf({ station: 'reviewer', round: 1, verdict: 'fix-then-repass' }),
			],
		},
		expected: { kind: 'station', station: 'fixer', check: null, round: 1 },
	},
	{
		title: 'R7 guard: the top round, a reviewer run failed only -> the reviewer of round 1 again',
		records: {
			timeline: [...TOP_ROUND_ONE, ...runOf({ station: 'reviewer', round: 1, verdict: 'failed' })],
		},
		expected: { kind: 'station', station: 'reviewer', check: null, round: 1 },
	},
	{
		title:
			'R8: reopened at round 2, parallel reviewer 2 starts, one approve, then the other failed, the claim of step 1 after the last edit -> land',
		records: {
			timeline: [
				...REOPENED_AT_TWO,
				...parallelOf({ station: 'reviewer', round: 2, first: 'approve', second: 'failed' }),
			],
			reopenRounds: [2],
		},
		expected: { kind: 'land', station: null, check: null, round: null },
	},
	{
		title:
			'R8 guard, swapped: reopened at round 2, parallel reviewer 2 starts, one failed, then the other approve -> land',
		records: {
			timeline: [
				...REOPENED_AT_TWO,
				...parallelOf({ station: 'reviewer', round: 2, first: 'failed', second: 'approve' }),
			],
			reopenRounds: [2],
		},
		expected: { kind: 'land', station: null, check: null, round: null },
	},
	{
		title:
			'R9: the top round, parallel reviewer starts, one ends back (a passed round), then the other failed -> the snapshot of round 2',
		records: {
			timeline: [
				...TOP_ROUND_ONE,
				...parallelOf({ station: 'reviewer', round: 1, first: 'back', second: 'failed' }),
			],
		},
		expected: { kind: 'snapshot', station: null, check: null, round: 2 },
	},
]

describe('nextStation over a round station with two ends in a round', () => {
	it.each(TWO_END_ROWS)('$title', ({ records, expected }) => {
		const walked = nextStation(walkRecords(records))

		expect({
			kind: walked.kind,
			station: walked.station,
			check: walked.check,
			round: walked.round,
		}).toEqual(expected)
	})
})

describe('nextStation over a superseded round', () => {
	it.each(ROWS)('$title', ({ records, expected }) => {
		const walked = nextStation(walkRecords(records))

		expect({
			kind: walked.kind,
			station: walked.station,
			check: walked.check,
			round: walked.round,
		}).toMatchObject(expected)
	})
})
