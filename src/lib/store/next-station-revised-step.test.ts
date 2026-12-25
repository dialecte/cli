/**
 * `nextStation` after a test revision of an implemented step (STP-1 D1, rows A-1..A-5d, A-7, A-10, A-11, A-12b, A-12c, A-13, A-16): the
 * walk asks a whole `tdd green` (a check), never the implementer, and a passing whole green after the test review
 * closes the step; a failed one names the implementer. Each row is a whole timeline; every expectation is a fact of
 * the walk (kind, station, check, step, why), the new `why` lines written out.
 */
import { START_AT } from '../../../test/next-station-routes.constants.ts'
import { checked, deadRoutes, ended } from '../../../test/next-station-routes.ts'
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
	steps: 1,
	effort: 'medium',
	flow: 'ci-first',
	producer: true,
	registered: false,
	checks: 'events',
	worktreeRecords: false,
	beyondCap: [],
	timeline: [],
}

const GREEN_ASKED = 'step 1: revised after implementation, a passing whole tdd green closes it'
const GREEN_FAILED =
	'step 1: the whole tdd green failed after the revision (a red case of this step or of a later one), the implementer repairs it'
const NOT_IMPLEMENTED = 'step 1: tests approved, not implemented'
const CLAIM_UNCHECKED = 'implementer step 1 ended, claim unchecked'

const STEP_DONE = { kind: 'snapshot', round: 1, why: 'round 1 not snapshot' } as const
const GREEN_CHECK = { kind: 'check', check: 'tdd-green', step: 1 } as const
const IMPLEMENTER_NAMED = { kind: 'station', station: 'implementer', step: 1 } as const

/** A row as an each-case: its whole name as the title, then the row. */
function titled(row: Row): [string, Row] {
	return [row.name, row]
}

/** Step 1 written, red, approved, implemented and proven by a whole green. */
function implemented(): TimelineEntry[] {
	return [
		...ended({ station: 'test-writer', step: 1 }),
		checked({ check: 'tdd-red' }),
		...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
		...ended({ station: 'implementer', step: 1 }),
		checked({ check: 'tdd-green' }),
	]
}

/** The same step revised: a test-writer run after the implementer's end, its red, its approving review. */
function revised(): TimelineEntry[] {
	return [
		...implemented(),
		...ended({ station: 'test-writer', step: 1 }),
		checked({ check: 'tdd-red' }),
		...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
	]
}

/** A run of a station with `within` recorded between its start and its end. */
function endedAround(params: {
	station: string
	step?: number
	verdict?: 'approve'
	within: TimelineEntry[]
}): TimelineEntry[] {
	const { within, ...station } = params
	const [start, end] = ended(station)
	return [start, ...within, end]
}

const NARROWED_PASS: TimelineEntry = {
	kind: 'check',
	check: 'tdd-green',
	passed: true,
	throwaway: false,
	narrowed: true,
}

const NARROWED_FAIL: TimelineEntry = { ...NARROWED_PASS, passed: false }

const OPEN_IMPLEMENTER: TimelineEntry = {
	kind: 'station.start',
	run: 'run-open-implementer',
	station: 'implementer',
	step: 1,
	at: START_AT,
}

const ROWS: Row[] = [
	{
		name: 'A-1: a passing whole green after the review, no edit between: the step is done (0740)',
		records: { timeline: [...revised(), checked({ check: 'tdd-green' })] },
		expected: STEP_DONE,
	},
	{
		name: 'A-2: no green after the review, the window open: tdd green asked, never the implementer',
		records: { timeline: revised() },
		expected: { ...GREEN_CHECK, why: GREEN_ASKED },
	},
	{
		name: 'A-3: a failed whole green after the review: the implementer, the why naming the failed green',
		records: { timeline: [...revised(), checked({ check: 'tdd-green', passed: false })] },
		expected: { ...IMPLEMENTER_NAMED, why: GREEN_FAILED },
	},
	{
		name: 'A-4: a narrowed green after the review is skipped: the green is asked',
		records: { timeline: [...revised(), NARROWED_PASS] },
		expected: { ...GREEN_CHECK, why: GREEN_ASKED },
	},
	{
		name: 'A-4: a whole pass then a narrowed fail: the step is done',
		records: { timeline: [...revised(), checked({ check: 'tdd-green' }), NARROWED_FAIL] },
		expected: STEP_DONE,
	},
	{
		name: 'A-5a: a fixer started between the review end and any green (window closed): the implementer, the edit named',
		records: {
			timeline: [...revised(), ...ended({ station: 'fixer', round: 1, verdict: 'fixed' })],
		},
		expected: {
			...IMPLEMENTER_NAMED,
			why: 'step 1: revised after implementation, then fixer start: an implementer run closes it',
		},
	},
	{
		name: "A-5a: a later step's test-writer started between the review end and any green: the implementer, the edit named",
		records: {
			steps: 2,
			timeline: [...revised(), ...ended({ station: 'test-writer', step: 2 })],
		},
		expected: {
			...IMPLEMENTER_NAMED,
			why: 'step 1: revised after implementation, then test-writer start: an implementer run closes it',
		},
	},
	{
		name: 'A-5a: a fixer started after the review, then a passing whole green after it: the green is outside the closed window, the implementer, the edit named',
		records: {
			timeline: [
				...revised(),
				...ended({ station: 'fixer', round: 1, verdict: 'fixed' }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: {
			...IMPLEMENTER_NAMED,
			why: 'step 1: revised after implementation, then fixer start: an implementer run closes it',
		},
	},
	{
		name: "A-5a: a later step's test-writer started after the review, then a passing whole green after it: the green is outside the closed window, the implementer, the edit named",
		records: {
			steps: 2,
			timeline: [
				...revised(),
				...ended({ station: 'test-writer', step: 2 }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: {
			...IMPLEMENTER_NAMED,
			why: 'step 1: revised after implementation, then test-writer start: an implementer run closes it',
		},
	},
	{
		name: 'A-5b: a test-writer end of this step between the review and the green: written moves, tdd red asked',
		records: {
			timeline: [
				...revised(),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: {
			kind: 'check',
			check: 'tdd-red',
			step: 1,
			why: 'test-writer step 1 ended, red not proved',
		},
	},
	{
		name: 'A-5c: an implementer end of this step after an earlier green: the claim path asks its own green',
		records: {
			timeline: [
				...revised(),
				checked({ check: 'tdd-green' }),
				...ended({ station: 'implementer', step: 1 }),
			],
		},
		expected: { ...GREEN_CHECK, why: CLAIM_UNCHECKED },
	},
	{
		name: 'A-5d: an implementer start without an end: running',
		records: { timeline: [...revised(), OPEN_IMPLEMENTER] },
		expected: { kind: 'running', station: 'implementer', step: 1 },
	},
	{
		name: 'A-7: records mode, the same sequence with its green and fast gate: the implementer, as today',
		records: {
			checks: 'records',
			timeline: [...revised(), checked({ check: 'tdd-green' }), checked({ check: 'gate-fast' })],
		},
		expected: { ...IMPLEMENTER_NAMED, why: NOT_IMPLEMENTED },
	},
	{
		name: 'A-10: a green only between the red and the review: not in the window, the green is asked',
		records: {
			timeline: [
				...implemented(),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				checked({ check: 'tdd-green' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
			],
		},
		expected: { ...GREEN_CHECK, why: GREEN_ASKED },
	},
	{
		name: "A-10: a green inside the reviewer's run: not in the window, the green is asked",
		records: {
			timeline: [
				...implemented(),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...endedAround({
					station: 'test-reviewer',
					step: 1,
					verdict: 'approve',
					within: [checked({ check: 'tdd-green' })],
				}),
			],
		},
		expected: { ...GREEN_CHECK, why: GREEN_ASKED },
	},
	{
		name: 'A-11: a pass then a fail in the window: no proof, the implementer with the failed-green why',
		records: {
			timeline: [
				...revised(),
				checked({ check: 'tdd-green' }),
				checked({ check: 'tdd-green', passed: false }),
			],
		},
		expected: { ...IMPLEMENTER_NAMED, why: GREEN_FAILED },
	},
	{
		name: 'A-11: a fail then a pass in the window: the last point decides, the step is done',
		records: {
			timeline: [
				...revised(),
				checked({ check: 'tdd-green', passed: false }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: STEP_DONE,
	},
	{
		name: "A-12b: FC-2's shape, the implementer end after the test-writer's and a late approve, no revision: as today",
		records: {
			timeline: [
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'implementer', step: 1 }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
			],
		},
		expected: { ...IMPLEMENTER_NAMED, why: NOT_IMPLEMENTED },
	},
	{
		name: 'A-12c: a back then an approve after the revision, a green only before the approve: the window starts at the approve, the green is asked',
		records: {
			timeline: [
				...implemented(),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'back' }),
				checked({ check: 'tdd-green' }),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
			],
		},
		expected: { ...GREEN_CHECK, why: GREEN_ASKED },
	},
	{
		name: 'A-12c: a back then an approve after the revision, a passing green after the approve: the step is done',
		records: {
			timeline: [
				...implemented(),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'back' }),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: STEP_DONE,
	},
	{
		name: 'A-13: a redo implementer end after the revision, then one green: the step is done',
		records: {
			timeline: [
				...revised(),
				...ended({ station: 'implementer', step: 1 }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: STEP_DONE,
	},
	{
		name: "A-16: the route's tdd red passes after the revision: the walk asks the test-reviewer",
		records: {
			timeline: [
				...revised(),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
			],
		},
		expected: {
			kind: 'station',
			station: 'test-reviewer',
			step: 1,
			why: 'step 1: tests not reviewed',
		},
	},
	{
		name: "A-16: the route's tdd red is refused after the revision: the walk asks tdd red",
		records: {
			timeline: [
				...revised(),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red', passed: false }),
			],
		},
		expected: {
			kind: 'check',
			check: 'tdd-red',
			step: 1,
			why: 'test-writer step 1 ended, red not proved',
		},
	},
]

describe('nextStation after a test revision of an implemented step', () => {
	it.each(ROWS.map(titled))('%s', (_title, { records, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, ...records })).toMatchObject(expected)
	})
})

describe('every next line of a revised step names a route that can pass', () => {
	it('no row of ROWS prints a dead end', () => {
		expect(deadRoutes({ rows: ROWS, base: BASE_RECORDS })).toEqual([])
	})
})
