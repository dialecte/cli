/**
 * `nextStation` when a later step's implementer ran after an earlier step was bounded (STP-1 D5, rows A-19..A-23): a
 * later step's implementer end whose claim a passing whole green proves closes the earlier step too; an unproven
 * claim asks `tdd green` for the later step, never the earlier step's implementer; a claim whose window an edit
 * closed, and records mode, keep the earlier step's implementer. A-24 stays WLK-G-a's W-10.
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

const STEP_TWO_GREEN_ASKED = {
	kind: 'check',
	check: 'tdd-green',
	step: 2,
	why: 'implementer step 2 ended, claim unchecked',
} as const

const STEP_TWO_GREEN_ASKED_NAMED = {
	...STEP_TWO_GREEN_ASKED,
	why: 'implementer step 2 ended, claim unchecked; the last tdd green named its tests',
} as const

const NARROWED_PASS: TimelineEntry = {
	kind: 'check',
	check: 'tdd-green',
	passed: true,
	throwaway: false,
	narrowed: true,
}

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

/** The B1 replay before any green: step 1 revised after its proof, step 2 approved, step 2 implemented. */
function revisedThenLaterImplemented(): TimelineEntry[] {
	return [
		...proven(1),
		...approved(2),
		...approved(1),
		...ended({ station: 'implementer', step: 2 }),
	]
}

/** The plain claim path before any later green: step 1 implemented, a whole green failed, step 2 implemented. */
function claimThenLaterImplemented(): TimelineEntry[] {
	return [
		...approved(1),
		...approved(2),
		...ended({ station: 'implementer', step: 1 }),
		checked({ check: 'tdd-green', passed: false }),
		...ended({ station: 'implementer', step: 2 }),
	]
}

const PROOF_ROWS: Row[] = [
	{
		name: "A-19: a later step's implementer ran after step 1's revision, one passing whole green: both steps done",
		records: {
			timeline: [...revisedThenLaterImplemented(), checked({ check: 'tdd-green' })],
		},
		expected: STEP_DONE,
	},
	{
		name: "A-19: a failed whole green before the later step's implementer, then a passing one: both steps done",
		records: {
			timeline: [
				...proven(1),
				...approved(2),
				...approved(1),
				checked({ check: 'tdd-green', passed: false }),
				...ended({ station: 'implementer', step: 2 }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: STEP_DONE,
	},
	{
		name: 'A-20: step 1 implemented, a failed whole green, step 2 implemented, a passing whole green: both steps done',
		records: {
			timeline: [...claimThenLaterImplemented(), checked({ check: 'tdd-green' })],
		},
		expected: STEP_DONE,
	},
	{
		name: 'A-22: three steps, step 1 revised, the implementers of steps 2 and 3 ended, one passing whole green: all steps done',
		records: {
			steps: 3,
			timeline: [
				...proven(1),
				...approved(2),
				...approved(3),
				...approved(1),
				...ended({ station: 'implementer', step: 2 }),
				...ended({ station: 'implementer', step: 3 }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: STEP_DONE,
	},
]

const OPEN_ROWS: Row[] = [
	{
		name: "A-21: step 1 revised, step 2 implemented, no green after: the green is asked for step 2, not step 1's implementer",
		records: { timeline: revisedThenLaterImplemented() },
		expected: STEP_TWO_GREEN_ASKED,
	},
	{
		name: "A-21: step 1 revised, step 2 implemented, a failed whole green after: the green is asked for step 2, not step 1's implementer",
		records: {
			timeline: [...revisedThenLaterImplemented(), checked({ check: 'tdd-green', passed: false })],
		},
		expected: STEP_TWO_GREEN_ASKED,
	},
	{
		name: "A-21: step 1 revised, step 2 implemented, only a narrowed passing green after: the green is asked for step 2, not step 1's implementer",
		records: { timeline: [...revisedThenLaterImplemented(), NARROWED_PASS] },
		expected: STEP_TWO_GREEN_ASKED_NAMED,
	},
	{
		name: "A-21: claim path, step 2 implemented after a failed green, no green after: the green is asked for step 2, not step 1's implementer",
		records: { timeline: claimThenLaterImplemented() },
		expected: STEP_TWO_GREEN_ASKED,
	},
	{
		name: "A-21: claim path, step 2 implemented after a failed green, a failed whole green after: the green is asked for step 2, not step 1's implementer",
		records: {
			timeline: [...claimThenLaterImplemented(), checked({ check: 'tdd-green', passed: false })],
		},
		expected: STEP_TWO_GREEN_ASKED,
	},
	{
		name: "A-21: claim path, step 2 implemented after a failed green, only a narrowed passing green after: the green is asked for step 2, not step 1's implementer",
		records: { timeline: [...claimThenLaterImplemented(), NARROWED_PASS] },
		expected: STEP_TWO_GREEN_ASKED_NAMED,
	},
]

const KEPT_ROWS: Row[] = [
	{
		name: "A-23: step 2's own revision closes its window before any green: step 1's implementer, the window-closed why",
		records: {
			timeline: [...revisedThenLaterImplemented(), ...ended({ station: 'test-writer', step: 2 })],
		},
		expected: {
			kind: 'station',
			station: 'implementer',
			step: 1,
			why: 'step 1: revised after implementation, then implementer start: an implementer run closes it',
		},
	},
	{
		name: "A-23: records mode, the A-19 sequence with its passing green: step 1's implementer, tests approved, not implemented",
		records: {
			checks: 'records',
			timeline: [...revisedThenLaterImplemented(), checked({ check: 'tdd-green' })],
		},
		expected: {
			kind: 'station',
			station: 'implementer',
			step: 1,
			why: 'step 1: tests approved, not implemented',
		},
	},
]

describe('nextStation when a later step implemented after an earlier step was bounded', () => {
	it.each(PROOF_ROWS.map(titled))('%s', (_title, { records, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, ...records })).toMatchObject(expected)
	})

	it.each(OPEN_ROWS.map(titled))('%s', (_title, { records, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, ...records })).toMatchObject(expected)
	})

	it.each(KEPT_ROWS.map(titled))('%s', (_title, { records, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, ...records })).toMatchObject(expected)
	})
})
