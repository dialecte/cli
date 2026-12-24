/**
 * The one current round (WRD-1 design D1, rows P1a-P2): the highest round a completed reviewer end reviewed, and the
 * two tests the walk and the start check read from it. Pure rows, one table per function: each row reads it once.
 */
import { highestReviewedRound, isStaleSnapshotRound, isSupersededRound } from './round-order.ts'

import { describe, expect, it } from 'vitest'

import type { RoundOrderEnd } from './round-order.types.ts'

type HighestRow = { title: string; ends: RoundOrderEnd[]; expected: number }

type SupersededRow = { title: string; round: number; highest: number; expected: boolean }

type StaleRow = { title: string; round: number; highestSnapshot: number; expected: boolean }

const ROUNDS_1_AND_3: RoundOrderEnd[] = [
	{ station: 'reviewer', round: 1, completed: true },
	{ station: 'reviewer', round: 3, completed: true },
]

const FAILED_ROUND_5: RoundOrderEnd = { station: 'reviewer', round: 5, completed: false }

const HIGHEST_ROWS: HighestRow[] = [
	{ title: 'P1a: no reviewer end -> 0', ends: [], expected: 0 },
	{
		title: 'P1b: completed reviewer ends of rounds 1 and 3 -> 3',
		ends: ROUNDS_1_AND_3,
		expected: 3,
	},
	{
		title: 'P1c: and a reviewer end of round 5 not completed -> 3',
		ends: [...ROUNDS_1_AND_3, FAILED_ROUND_5],
		expected: 3,
	},
	{
		title: 'P1d: and a completed fixer end of round 4 -> 3',
		ends: [...ROUNDS_1_AND_3, FAILED_ROUND_5, { station: 'fixer', round: 4, completed: true }],
		expected: 3,
	},
]

const SUPERSEDED_ROWS: SupersededRow[] = [
	{ title: 'P2: round 2, highest 5 -> true', round: 2, highest: 5, expected: true },
	{ title: 'P2: round 5, highest 5 -> false', round: 5, highest: 5, expected: false },
	{ title: 'P2: round 6, highest 5 -> false', round: 6, highest: 5, expected: false },
	{
		title: 'P2: round 1, highest 0 (nothing reviewed) -> false',
		round: 1,
		highest: 0,
		expected: false,
	},
]

const STALE_ROWS: StaleRow[] = [
	{
		title: 'P2: round 3, highest snapshot 4 -> true',
		round: 3,
		highestSnapshot: 4,
		expected: true,
	},
	{
		title: 'P2: round 4, highest snapshot 4 -> false',
		round: 4,
		highestSnapshot: 4,
		expected: false,
	},
	{
		title: 'P2: round 5, highest snapshot 4 -> false',
		round: 5,
		highestSnapshot: 4,
		expected: false,
	},
]

describe('highestReviewedRound', () => {
	it.each(HIGHEST_ROWS)('$title', ({ ends, expected }) => {
		expect(highestReviewedRound({ ends })).toBe(expected)
	})
})

describe('isSupersededRound', () => {
	it.each(SUPERSEDED_ROWS)('$title', ({ round, highest, expected }) => {
		expect(isSupersededRound({ round, highest })).toBe(expected)
	})
})

describe('isStaleSnapshotRound', () => {
	it.each(STALE_ROWS)('$title', ({ round, highestSnapshot, expected }) => {
		expect(isStaleSnapshotRound({ round, highestSnapshot })).toBe(expected)
	})
})
