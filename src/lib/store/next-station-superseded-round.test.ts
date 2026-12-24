/**
 * `nextStation` over a superseded round (WRD-1 design D2, rows W1-W8): the walk starts its round loop at the highest
 * round a completed reviewer reviewed, and skips an unreviewed round below the highest snapshot round, so it never
 * asks a round the start check refuses. Pure rows over `walkRecords` (a CI-first lot of one step, effort high: cap 3);
 * every expectation is a fact of the walk (kind, station, check, round).
 */
import { walkRecords } from '../../../test/reopen-lot.ts'
import { nextStation } from './next-station.ts'

import { describe, expect, it } from 'vitest'

import type { WalkMove } from '../../../test/reopen-lot.types.ts'
import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationRecords } from './next-station.types.ts'

type Row = {
	title: string
	records: Partial<StationRecords> & { moves: WalkMove[] }
	expected: Partial<LotStatusStation>
}

/** Step 1 done: its test, red, reviewed, its production, green and fast gate. */
const STEP_ONE: WalkMove[] = [
	{ station: 'test-writer', step: 1 },
	{ check: 'tdd-red' },
	{ station: 'test-reviewer', step: 1, verdict: 'approve' },
	{ station: 'implementer', step: 1 },
	{ check: 'tdd-green' },
	{ check: 'gate-fast' },
]

/** A round snapshot and reviewed `fix-then-repass`, its fixer ended and its claim checked by the fast gate. */
function fixedRound(round: number): WalkMove[] {
	return [
		{ snapshot: round },
		{ station: 'reviewer', round, verdict: 'fix-then-repass' },
		{ station: 'fixer', round, verdict: 'fixed' },
		{ check: 'gate-fast' },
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
	{ check: 'gate-fast' },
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
