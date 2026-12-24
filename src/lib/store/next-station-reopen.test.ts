/**
 * `nextStation` after a reopen (RW-1 design 3.4, rows W1-W5): the walk goes on at the reopen round once the earlier
 * round is approved, and an approving reviewer end of that round after the last edit stands for the independent review.
 * Pure rows over `walkRecords`; every expectation is a fact of the walk (kind, station, check, round).
 */
import { walkRecords } from '../../../test/reopen-lot.ts'
import { nextStation } from './next-station.ts'

import { describe, expect, it } from 'vitest'

import type { WalkMove } from '../../../test/reopen-lot.types.ts'
import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationRecords } from './next-station.types.ts'

type Row = {
	name: string
	records: Partial<StationRecords> & { moves: WalkMove[] }
	expected: Partial<LotStatusStation>
}

/** Step 1 done and reviewed in round 1 (approved): the lot's first landing. */
const FIRST_LANDING: WalkMove[] = [
	{ station: 'test-writer', step: 1 },
	{ check: 'tdd-red' },
	{ station: 'test-reviewer', step: 1, verdict: 'approve' },
	{ station: 'implementer', step: 1 },
	{ check: 'tdd-green' },
	{ check: 'gate-fast' },
	{ snapshot: 1 },
	{ station: 'reviewer', round: 1, verdict: 'approve' },
	{ station: 'independent-reviewer', verdict: 'approve' },
]

/** The reopen's own step 1: its test, red, reviewed, its production, green and fast gate. */
const REOPEN_STEP: WalkMove[] = [
	{ station: 'test-writer', step: 1 },
	{ check: 'tdd-red' },
	{ station: 'test-reviewer', step: 1, verdict: 'approve' },
	{ station: 'implementer', step: 1 },
	{ check: 'tdd-green' },
	{ check: 'gate-fast' },
]

const REOPENED = { reopenRounds: [2], beyondCap: [2] }

const ROWS: Row[] = [
	{
		name: 'W1: the reopen round 2 is snapshotted once round 1 is approved and the reopen step is done',
		records: { moves: [...FIRST_LANDING, ...REOPEN_STEP], ...REOPENED },
		expected: { kind: 'snapshot', round: 2 },
	},
	{
		name: 'W2: its reviewer is asked once round 2 is snapshotted',
		records: {
			moves: [...FIRST_LANDING, ...REOPEN_STEP, { snapshot: 2 }],
			...REOPENED,
		},
		expected: { kind: 'station', station: 'reviewer', round: 2 },
	},
	{
		name: 'W3: an approving reviewer of round 2 after the last edit stands for the independent review: land',
		records: {
			moves: [
				...FIRST_LANDING,
				...REOPEN_STEP,
				{ snapshot: 2 },
				{ station: 'reviewer', round: 2, verdict: 'approve' },
				{ check: 'gate-fast' },
			],
			...REOPENED,
		},
		expected: { kind: 'land', station: null },
	},
	{
		name: 'W4: an edit after the reviewer of round 2 (green and fast gate redone) asks the independent review again',
		records: {
			moves: [
				...FIRST_LANDING,
				...REOPEN_STEP,
				{ snapshot: 2 },
				{ station: 'reviewer', round: 2, verdict: 'approve' },
				{ station: 'implementer', step: 1 },
				{ check: 'tdd-green' },
				{ check: 'gate-fast' },
			],
			...REOPENED,
		},
		expected: { kind: 'station', station: 'independent-reviewer' },
	},
	{
		name: 'W5: without a reopen round the walk closes as today: the independent review',
		records: { moves: [...FIRST_LANDING, ...REOPEN_STEP], beyondCap: [2] },
		expected: { kind: 'station', station: 'independent-reviewer' },
	},
]

describe('nextStation on a reopened lot', () => {
	it.each(ROWS)('$name', ({ records, expected }) => {
		const walked = nextStation(walkRecords(records))

		expect({
			kind: walked.kind,
			station: walked.station,
			check: walked.check,
			round: walked.round,
		}).toMatchObject(expected)
	})
})
