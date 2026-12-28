/**
 * `nextStation` when a red carries the fingerprint of its tests: the last test review of those tests decides, whether
 * it ran before or after that red, and a review that read other tests, or none, is no review of them. A person's skip
 * and a red with no fingerprint keep the order rule.
 */
import { checked, deadRoutes, ended } from '../../../test/next-station-routes.ts'
import { nextStation } from './next-station.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationRecords, StationVerdict, TimelineEntry } from './next-station.types.ts'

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

const TESTS_A = 'a'.repeat(64)
const TESTS_B = 'b'.repeat(64)
const TESTS_C = 'c'.repeat(64)

const IMPLEMENTER = {
	kind: 'station',
	station: 'implementer',
	step: 1,
	why: 'step 1: tests approved, not implemented',
} as const
const REVIEW = {
	kind: 'station',
	station: 'test-reviewer',
	step: 1,
	why: 'step 1: tests not reviewed',
} as const
const WRITER_BACK = {
	kind: 'station',
	station: 'test-writer',
	step: 1,
	why: 'test review back 1 of 2',
} as const
const NEW_RED = {
	kind: 'check',
	check: 'tdd-red',
	step: 1,
	why: 'step 1: the review approved other tests than the red read, a new tdd red is needed',
} as const
const TEST_WRONG = {
	kind: 'station',
	station: 'test-writer',
	step: 1,
	why: 'the implementer says a test is wrong',
} as const

function written(step = 1): TimelineEntry[] {
	return ended({ station: 'test-writer', step })
}

function red(tests?: string): TimelineEntry {
	return checked({ check: 'tdd-red', tests })
}

function review(verdict: StationVerdict, tests?: string, step = 1): TimelineEntry[] {
	return ended({ station: 'test-reviewer', step, verdict, tests })
}

function implementer(verdict?: StationVerdict): TimelineEntry[] {
	return ended({ station: 'implementer', step: 1, verdict })
}

/** An approving test review end recorded alone: its start line is absent or damaged. */
function endAlone(tests?: string): TimelineEntry[] {
	const [, end] = ended({ station: 'test-reviewer', step: 1, verdict: 'approve', tests })
	return [end]
}

/** A person's skip of the step's test review: an approving end recorded alone, with no tests. */
function skip(): TimelineEntry[] {
	return endAlone()
}

/** Step 1 written, proved red, approved, implemented and green. */
const IMPLEMENTED: TimelineEntry[] = [
	...written(),
	red(TESTS_A),
	...review('approve', TESTS_A),
	...implementer(),
	checked({ check: 'tdd-green' }),
]

function row(name: string, timeline: TimelineEntry[], expected: Row['expected']): Row {
	return { name, records: { timeline }, expected }
}

const ROWS: Row[] = [
	row(
		'approved, then the same red again: no second review',
		[...written(), red(TESTS_A), ...review('approve', TESTS_A), red(TESTS_A)],
		IMPLEMENTER,
	),
	row(
		'approved before the red of the same tests: no second review',
		[...written(), ...review('approve', TESTS_A), red(TESTS_A)],
		IMPLEMENTER,
	),
	row(
		'the tests reverted to the approved ones after a back on others: no second review',
		[
			...written(),
			red(TESTS_A),
			...review('approve', TESTS_A),
			...written(),
			red(TESTS_B),
			...review('back', TESTS_B),
			...written(),
			red(TESTS_A),
		],
		IMPLEMENTER,
	),
	row(
		'an approve with no tests before a red that has them: the review is asked',
		[...written(), ...review('approve'), red(TESTS_A)],
		REVIEW,
	),
	row(
		'an approve with no tests after a red that has them: the review is asked',
		[...written(), red(TESTS_A), ...review('approve')],
		REVIEW,
	),
	row(
		'the tests changed: the review is asked',
		[...written(), red(TESTS_A), ...review('approve', TESTS_A), ...written(), red(TESTS_B)],
		REVIEW,
	),
	row(
		'an approve after the red that read other tests: a new red is asked, not a second review',
		[...written(), red(TESTS_B), ...review('approve', TESTS_A)],
		NEW_RED,
	),
	row(
		'the red of the approved tests after that: the implementer',
		[...written(), red(TESTS_B), ...review('approve', TESTS_A), red(TESTS_A)],
		IMPLEMENTER,
	),
	row(
		'a red of third tests after that approve: the review is asked',
		[...written(), red(TESTS_B), ...review('approve', TESTS_A), red(TESTS_C)],
		REVIEW,
	),
	row(
		'an approve on other tests after an edit station since the writer: the test-writer',
		[...written(), red(TESTS_B), ...review('approve', TESTS_A), ...implementer('failed')],
		{
			kind: 'station',
			station: 'test-writer',
			step: 1,
			why: 'test-writer step 1 ended, red not proved; the implementer start after it closed its window',
		},
	),
	row(
		'an approve on other tests of a step already implemented: a new red is asked',
		[...IMPLEMENTED, ...written(), red(TESTS_B), ...review('approve', TESTS_C)],
		NEW_RED,
	),
	row(
		'the red of the approved tests on a step already implemented: the green is asked',
		[...IMPLEMENTED, ...written(), red(TESTS_B), ...review('approve', TESTS_C), red(TESTS_C)],
		{ kind: 'check', check: 'tdd-green', step: 1 },
	),
	row(
		'a back, a rewrite that left the tests unchanged, an approve on others: a new red is asked',
		[
			...written(),
			red(TESTS_A),
			...review('back', TESTS_A),
			...written(),
			red(TESTS_A),
			...review('approve', TESTS_B),
		],
		NEW_RED,
	),
	row(
		'an implementer back after an approve that followed the red: the test-writer',
		[...written(), red(TESTS_A), ...review('approve', TESTS_A), ...implementer('back')],
		TEST_WRONG,
	),
	row(
		'an implementer back after an approve that preceded the red: the test-writer',
		[...written(), ...review('approve', TESTS_A), red(TESTS_A), ...implementer('back')],
		TEST_WRONG,
	),
	row(
		'a review with no tests after an implementer back: the test-writer',
		[
			...written(),
			red(TESTS_A),
			...review('approve', TESTS_A),
			...implementer('back'),
			...review('approve'),
		],
		TEST_WRONG,
	),
	row(
		'an approving end alone that carries other tests is no skip: a new red is asked',
		[...written(), red(TESTS_A), ...endAlone(TESTS_B)],
		NEW_RED,
	),
	row(
		'an implementer ended before the approve: it must end again after the approve',
		[...written(), red(TESTS_A), ...implementer(), ...review('approve', TESTS_A)],
		IMPLEMENTER,
	),
	row(
		'only a failed review of the red: the review is asked',
		[...written(), red(TESTS_A), ...review('failed', TESTS_A)],
		{ kind: 'station', station: 'test-reviewer', step: 1 },
	),
	row(
		'only a review stopped by a limit: the review is asked',
		[...written(), red(TESTS_A), ...review('limit', TESTS_A)],
		{ kind: 'station', station: 'test-reviewer', step: 1 },
	),
	row(
		'revised after implementation with the approved tests: the green is asked, no second review',
		[
			...written(),
			red(TESTS_A),
			...review('approve', TESTS_A),
			...implementer(),
			checked({ check: 'tdd-green' }),
			...written(),
			red(TESTS_A),
		],
		{
			kind: 'check',
			check: 'tdd-green',
			step: 1,
			why: 'step 1: revised after implementation, a passing whole tdd green closes it',
		},
	),
	row(
		'approve then back on the same tests: the back decides',
		[...written(), red(TESTS_A), ...review('approve', TESTS_A), ...review('back', TESTS_A)],
		WRITER_BACK,
	),
	row(
		'back before the red of the same tests: the tests were run again, the review is asked',
		[...written(), red(TESTS_A), ...review('back', TESTS_A), ...written(), red(TESTS_A)],
		REVIEW,
	),
	row(
		'approve then back, then the red again: the earlier approve does not stand, the review is asked',
		[
			...written(),
			red(TESTS_A),
			...review('approve', TESTS_A),
			...review('back', TESTS_A),
			red(TESTS_A),
		],
		REVIEW,
	),
	row(
		'the implementer says a test is wrong after the approve: no earlier approve stands',
		[
			...written(),
			red(TESTS_A),
			...review('approve', TESTS_A),
			...implementer('back'),
			...written(),
			red(TESTS_A),
		],
		REVIEW,
	),
	row(
		'an approve after the implementer back covers the same red run again',
		[
			...written(),
			red(TESTS_A),
			...review('approve', TESTS_A),
			...implementer('back'),
			...written(),
			red(TESTS_A),
			...review('approve', TESTS_A),
			red(TESTS_A),
		],
		IMPLEMENTER,
	),
	row(
		'a skip after the red: the implementer',
		[...written(), red(TESTS_A), ...skip()],
		IMPLEMENTER,
	),
	row(
		'a skip before the red keeps the order rule: the review is asked',
		[...written(), ...skip(), red(TESTS_A)],
		REVIEW,
	),
	row(
		'a red with no tests, an approve after it: the implementer',
		[...written(), red(), ...review('approve', TESTS_A)],
		IMPLEMENTER,
	),
	row(
		'a red with no tests, an approve before it: the review is asked',
		[...written(), ...review('approve', TESTS_A), red()],
		REVIEW,
	),
	{
		name: 'two steps: the second is approved before its red, no second review',
		records: {
			steps: 2,
			timeline: [
				...written(1),
				red(TESTS_A),
				...review('approve', TESTS_A),
				...implementer(),
				checked({ check: 'tdd-green' }),
				...written(2),
				...review('approve', TESTS_B, 2),
				red(TESTS_B),
			],
		},
		expected: { ...IMPLEMENTER, step: 2, why: 'step 2: tests approved, not implemented' },
	},
	{
		name: "two steps: the first step's approve does not cover the second",
		records: {
			steps: 2,
			timeline: [
				...written(1),
				red(TESTS_A),
				...review('approve', TESTS_A),
				...implementer(),
				checked({ check: 'tdd-green' }),
				...written(2),
				red(TESTS_A),
			],
		},
		expected: { ...REVIEW, step: 2, why: 'step 2: tests not reviewed' },
	},
]

describe('nextStation when the red carries its tests fingerprint', () => {
	it.each(ROWS.map((each) => [each.name, each] as const))('%s', (_name, { records, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, ...records })).toMatchObject(expected)
	})
})

describe('nextStation when a base move changes a test file between the red and its review', () => {
	it('asks one new red, then the step goes on to its round: no loop', () => {
		// the base moves after the red of A, so the review reads B
		const events: TimelineEntry[][] = [
			written(),
			[red(TESTS_A)],
			review('approve', TESTS_B),
			[red(TESTS_B)],
			implementer(),
			[checked({ check: 'tdd-green' })],
		]
		const nexts = events.map((_event, index) =>
			nextStation({ ...BASE_RECORDS, timeline: events.slice(0, index + 1).flat() }),
		)

		expect(nexts).toMatchObject([
			{ kind: 'check', check: 'tdd-red', step: 1 },
			REVIEW,
			NEW_RED,
			IMPLEMENTER,
			{ kind: 'check', check: 'tdd-green', step: 1 },
			{ kind: 'snapshot', round: 1 },
		])
	})
})

describe('every next line of a reviewed red names a route that can pass', () => {
	it('no row of ROWS prints a dead end', () => {
		expect(deadRoutes({ rows: ROWS, base: BASE_RECORDS })).toEqual([])
	})
})
