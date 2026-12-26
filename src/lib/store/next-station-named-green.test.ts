/**
 * `nextStation` after a `tdd green` that named its tests: it proves no claim, so the green stays asked, and the `why`
 * says that the last one named its tests. A later whole green, a named one before the claim's run, and a throwaway
 * one leave the `why` as it is. The later-step claim's rows are in `next-station-revised-step-later-proof.test.ts`.
 */
import { checked, ended } from '../../../test/next-station-routes.ts'
import { nextStation } from './next-station.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationRecords, TimelineEntry } from './next-station.types.ts'

type Row = {
	name: string
	timeline: TimelineEntry[]
	expected: Partial<LotStatusStation>
}

const BASE_RECORDS: StationRecords = {
	state: 'working',
	openQuestion: null,
	steps: 1,
	effort: 'high',
	flow: 'hand-over',
	producer: true,
	registered: false,
	checks: 'events',
	worktreeRecords: false,
	beyondCap: [],
	timeline: [],
}

const IMPLEMENTER_ASKED = {
	kind: 'check',
	check: 'tdd-green',
	step: 1,
	why: 'implementer step 1 ended, claim unchecked',
} as const

const IMPLEMENTER_NAMED = {
	...IMPLEMENTER_ASKED,
	why: 'implementer step 1 ended, claim unchecked; the last tdd green named its tests',
} as const

function namedGreen(params: { passed?: boolean; throwaway?: boolean } = {}): TimelineEntry {
	return {
		kind: 'check',
		check: 'tdd-green',
		passed: params.passed ?? true,
		throwaway: params.throwaway ?? false,
		narrowed: true,
	}
}

/** Step 1 written, red and approved. */
function approved(): TimelineEntry[] {
	return [
		...ended({ station: 'test-writer', step: 1 }),
		checked({ check: 'tdd-red' }),
		...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
	]
}

/** Step 1 implemented, its claim not checked. */
function implemented(): TimelineEntry[] {
	return [...approved(), ...ended({ station: 'implementer', step: 1 })]
}

/** Step 1 proven, round 1 snapshot taken. */
function snapshotTaken(): TimelineEntry[] {
	return [
		...implemented(),
		checked({ check: 'tdd-green' }),
		checked({ check: 'gate-fast' }),
		{ kind: 'snapshot', round: 1 },
	]
}

/** The round 1 reviewer asked for a fix and the fixer ended, its claim not checked. */
function roundFixed(): TimelineEntry[] {
	return [
		...snapshotTaken(),
		...ended({ station: 'reviewer', round: 1, verdict: 'fix-then-repass' }),
		...ended({ station: 'fixer', round: 1, verdict: 'fixed' }),
	]
}

/** The independent review asked for a fix and its fixer ended, its claim not checked. */
function independentFixed(): TimelineEntry[] {
	return [
		...snapshotTaken(),
		...ended({ station: 'reviewer', round: 1, verdict: 'approve' }),
		checked({ check: 'gate-full' }),
		checked({ check: 'contrib' }),
		...ended({ station: 'independent-reviewer', verdict: 'fix-then-repass' }),
		...ended({ station: 'fixer', verdict: 'fixed' }),
	]
}

/** The implementer's run with a passing named green between its start and its end. */
function namedInsideTheRun(): TimelineEntry[] {
	const [start, end] = ended({ station: 'implementer', step: 1 })

	return [...approved(), start, namedGreen(), end]
}

/** The implementer's end recorded alone (no start of its run), then a passing named green. */
function namedAfterAnEndAlone(): TimelineEntry[] {
	const [, end] = ended({ station: 'implementer', step: 1 })

	return [...approved(), end, namedGreen()]
}

/** A row as an each-case: its whole name as the title, then the row. */
function titled(row: Row): [string, Row] {
	return [row.name, row]
}

const NAMED_ROWS: Row[] = [
	{
		name: 'a passed named green after the implementer end: the why says the last tdd green named its tests',
		timeline: [...implemented(), namedGreen()],
		expected: IMPLEMENTER_NAMED,
	},
	{
		name: 'a failed named green after the implementer end: the same why',
		timeline: [...implemented(), namedGreen({ passed: false })],
		expected: IMPLEMENTER_NAMED,
	},
	{
		name: "a named green inside the implementer's run: the same why",
		timeline: namedInsideTheRun(),
		expected: IMPLEMENTER_NAMED,
	},
	{
		name: 'a named green after an implementer end with no start: the same why',
		timeline: namedAfterAnEndAlone(),
		expected: IMPLEMENTER_NAMED,
	},
	{
		name: "a named green after the round fixer's end: the fixer claim's why with the named end",
		timeline: [...roundFixed(), namedGreen()],
		expected: {
			kind: 'check',
			check: 'tdd-green',
			round: 1,
			why: 'fixer round 1 ended, claim unchecked; the last tdd green named its tests',
		},
	},
	{
		name: "a named green after the independent fixer's end: the fixer claim's why with the named end",
		timeline: [...independentFixed(), namedGreen()],
		expected: {
			kind: 'check',
			check: 'tdd-green',
			why: 'independent review fixer ended, claim unchecked; the last tdd green named its tests',
		},
	},
]

const UNCHANGED_ROWS: Row[] = [
	{
		name: 'a named green, then a failed whole green: the why does not mention the named one',
		timeline: [...implemented(), namedGreen(), checked({ check: 'tdd-green', passed: false })],
		expected: IMPLEMENTER_ASKED,
	},
	{
		name: "a named green before the implementer's run: the why does not mention it",
		timeline: [...approved(), namedGreen(), ...ended({ station: 'implementer', step: 1 })],
		expected: IMPLEMENTER_ASKED,
	},
	{
		name: 'a throwaway named green after the implementer end: the why does not mention it',
		timeline: [...implemented(), namedGreen({ throwaway: true })],
		expected: IMPLEMENTER_ASKED,
	},
]

describe('nextStation after a tdd green that named its tests', () => {
	it.each(NAMED_ROWS.map(titled))('%s', (_title, { timeline, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, timeline })).toMatchObject(expected)
	})

	it.each(UNCHANGED_ROWS.map(titled))('%s', (_title, { timeline, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, timeline })).toMatchObject(expected)
	})
})
