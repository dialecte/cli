/**
 * Every next line of `lot status` names a route that can pass, over the superseded-round shapes (WRD-1 design D4): the
 * route-pass check of the walk's CASES (`deadRoutes`: the route taken changes the next, and the `runAlready` mirror
 * accepts the round station named) over timelines built as the CASES build theirs, on a CI-first lot of one step,
 * effort high (cap 3).
 */
import { checked, deadRoutes, ended } from '../../../test/next-station-routes.ts'
import { walkRecords } from '../../../test/reopen-lot.ts'

import { describe, expect, it } from 'vitest'

import type { StationRecords, TimelineEntry } from './next-station.types.ts'

type Row = { name: string; records: Partial<StationRecords> }

/** A CI-first working lot of one step, effort high, with no record yet. */
const BASE = walkRecords()

/** Step 1 done: its test, red, reviewed, its production, green and fast gate. */
function stepOne(): TimelineEntry[] {
	return [
		...ended({ station: 'test-writer', step: 1 }),
		checked({ check: 'tdd-red' }),
		...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
		...ended({ station: 'implementer', step: 1 }),
		checked({ check: 'tdd-green' }),
		checked({ check: 'gate-fast' }),
	]
}

/** A round snapshot and reviewed `fix-then-repass`, its fixer ended and its claim checked by the fast gate. */
function fixedRound(round: number): TimelineEntry[] {
	return [
		{ kind: 'snapshot', round },
		...ended({ station: 'reviewer', round, verdict: 'fix-then-repass' }),
		...ended({ station: 'fixer', round, verdict: 'fixed' }),
		checked({ check: 'gate-fast' }),
	]
}

/** A round snapshot and approved by its reviewer. */
function approvedRound(round: number): TimelineEntry[] {
	return [{ kind: 'snapshot', round }, ...ended({ station: 'reviewer', round, verdict: 'approve' })]
}

/** Round 1 `back` (passed) and fixed, round 2 asked a fix no fixer ran, rounds 3-5 approved (4 and 5 by go-ahead). */
function supersededRounds(): TimelineEntry[] {
	return [
		...stepOne(),
		{ kind: 'snapshot', round: 1 },
		...ended({ station: 'reviewer', round: 1, verdict: 'back' }),
		...ended({ station: 'fixer', round: 1, verdict: 'fixed' }),
		checked({ check: 'gate-fast' }),
		{ kind: 'snapshot', round: 2 },
		...ended({ station: 'reviewer', round: 2, verdict: 'fix-then-repass' }),
		...approvedRound(3),
		...approvedRound(4),
		...approvedRound(5),
	]
}

const ROWS: Row[] = [
	{
		name: 'round 2 asked a fix no fixer ran, rounds 3-5 approved',
		records: { timeline: supersededRounds(), beyondCap: [4, 5] },
	},
	{
		name: 'the same rounds reopened at round 6, no snapshot 6',
		records: { timeline: supersededRounds(), beyondCap: [4, 5, 6], reopenRounds: [6] },
	},
	{
		name: 'rounds 1-2 fixed, snapshots 3 and 4 taken out of order, no reviewer of round 3',
		records: {
			timeline: [
				...stepOne(),
				...fixedRound(1),
				...fixedRound(2),
				{ kind: 'snapshot', round: 3 },
				{ kind: 'snapshot', round: 4 },
			],
			beyondCap: [4],
		},
	},
]

describe('every next line of lot status names a route that can pass, over superseded rounds', () => {
	it.each(ROWS)('$name -> its next is no dead end', (row) => {
		expect(deadRoutes({ rows: [row], base: BASE })).toEqual([])
	})
})
