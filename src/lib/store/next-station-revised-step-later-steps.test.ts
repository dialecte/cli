/**
 * `nextStation` after a test revision of an implemented step, with other steps and rounds around it (STP-1 D1, rows
 * A-6, A-12 where D1 is off, A-14 walk side, A-15, A-17): an edit station that starts after the green leaves the step closed; a later
 * step holding unimplemented reds makes the whole green fail and names the revised step's implementer once, then its
 * claim asks `tdd green` again; a reopen's revised step closes as any other; a later proven step stays done.
 */
import { checked, ended } from '../../../test/next-station-routes.ts'
import { nextStation } from './next-station.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationRecords, TimelineEntry } from './next-station.types.ts'

type Row = {
	name: string
	records: Partial<StationRecords>
	expected: Partial<LotStatusStation>
}

const BASE_RECORDS: StationRecords = {
	state: 'working',
	openQuestion: null,
	steps: 2,
	effort: 'medium',
	flow: 'ci-first',
	producer: true,
	registered: false,
	checks: 'events',
	worktreeRecords: false,
	beyondCap: [],
	timeline: [],
}

const STEP_DONE = { kind: 'snapshot', round: 1, why: 'round 1 not snapshot' } as const

/** A row as an each-case: its whole name as the title, then the row. */
function titled(row: Row): [string, Row] {
	return [row.name, row]
}

/** A step written, red, approved. */
function approved(step: number): TimelineEntry[] {
	return [
		...ended({ station: 'test-writer', step }),
		checked({ check: 'tdd-red' }),
		...ended({ station: 'test-reviewer', step, verdict: 'approve' }),
	]
}

/** A step approved, implemented and proven by a whole green. */
function proven(step: number): TimelineEntry[] {
	return [
		...approved(step),
		...ended({ station: 'implementer', step }),
		checked({ check: 'tdd-green' }),
	]
}

/** Step 1 revised after its implementation: the test-writer run, its red, its approving review. */
function revisedOne(): TimelineEntry[] {
	return [...proven(1), ...approved(1)]
}

/** Step 2 holds approved reds nobody implemented; step 1 is revised after them. */
function revisedWithLaterReds(): TimelineEntry[] {
	return [...proven(1), ...approved(2), ...approved(1)]
}

const IMPLEMENTER_NAMED = {
	kind: 'station',
	station: 'implementer',
	step: 1,
	why: 'step 1: tests approved, not implemented',
} as const

const ROWS: Row[] = [
	{
		name: "A-6: a later step's test-writer starts after the green: step 1 stays closed, step 2 goes on",
		records: {
			timeline: [
				...revisedOne(),
				checked({ check: 'tdd-green' }),
				...ended({ station: 'test-writer', step: 2 }),
			],
		},
		expected: {
			kind: 'check',
			check: 'tdd-red',
			step: 2,
			why: 'test-writer step 2 ended, red not proved',
		},
	},
	{
		name: 'A-6: a round fixer after the green: step 1 stays closed, the round goes on',
		records: {
			steps: 1,
			timeline: [
				...revisedOne(),
				checked({ check: 'tdd-green' }),
				{ kind: 'snapshot', round: 1 },
				...ended({ station: 'reviewer', round: 1, verdict: 'fix-then-repass' }),
				...ended({ station: 'fixer', round: 1, verdict: 'fixed' }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: { kind: 'snapshot', round: 2, why: 'round 2 not snapshot' },
	},
	{
		name: "A-14: a later step's unimplemented reds fail the whole green: step 1's implementer, the failed-green why",
		records: {
			timeline: [...revisedWithLaterReds(), checked({ check: 'tdd-green', passed: false })],
		},
		expected: {
			kind: 'station',
			station: 'implementer',
			step: 1,
			why: 'step 1: the whole tdd green failed after the revision (a red case of this step or of a later one), the implementer repairs it',
		},
	},
	{
		name: "A-14: after step 1's implementer ended, the claim path asks tdd green for step 1 again",
		records: {
			timeline: [
				...revisedWithLaterReds(),
				checked({ check: 'tdd-green', passed: false }),
				...ended({ station: 'implementer', step: 1 }),
			],
		},
		expected: {
			kind: 'check',
			check: 'tdd-green',
			step: 1,
			why: 'implementer step 1 ended, claim unchecked',
		},
	},
	{
		name: 'A-15: a reopen re-walks step 1 (test-writer, red, review, a passing green): the step is done as after any revision, the reopen round is next',
		records: {
			reopenRounds: [2],
			beyondCap: [2],
			timeline: [
				...proven(1),
				{ kind: 'snapshot', round: 1 },
				...ended({ station: 'reviewer', round: 1, verdict: 'approve' }),
				...ended({ station: 'independent-reviewer', verdict: 'approve' }),
				...approved(1),
				checked({ check: 'tdd-green' }),
			],
			steps: 1,
		},
		expected: { kind: 'snapshot', round: 2, why: 'round 2 not snapshot' },
	},
	{
		name: "A-17: a later step proven before step 1's revision, the green passes: step 1 done, the later step stays done",
		records: {
			timeline: [...proven(1), ...proven(2), ...approved(1), checked({ check: 'tdd-green' })],
		},
		expected: STEP_DONE,
	},
	{
		name: 'A-12: the last implementer end is back: as today, the implementer',
		records: {
			timeline: [
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
				...ended({ station: 'implementer', step: 1, verdict: 'back' }),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: IMPLEMENTER_NAMED,
	},
	{
		name: 'A-12: the last implementer end is not ended (exit 1): as today, the implementer',
		records: {
			timeline: [
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
				...ended({ station: 'implementer', step: 1, exit: 1 }),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: IMPLEMENTER_NAMED,
	},
	{
		name: 'A-12: checks none: as today, the implementer, no green asked',
		records: { checks: 'none', timeline: revisedOne() },
		expected: IMPLEMENTER_NAMED,
	},
	{
		name: 'A-12: no implementer end at all: tests approved, not implemented',
		records: {
			timeline: [
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
			],
		},
		expected: IMPLEMENTER_NAMED,
	},
]

describe('nextStation after a revision, with other steps and rounds around it', () => {
	it.each(ROWS.map(titled))('%s', (_title, { records, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, ...records })).toMatchObject(expected)
	})
})
