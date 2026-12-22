/**
 * The gate part folds gate records by their number in the repository's gate sequence, never by clock: a record folds
 * when it is numbered after the part's last, in number order, and a reused record speaks for its tree and for the run
 * it replays (a failure seen on another tree, or seen before that run). The part and each entry carry their number.
 */
import { gateRecordOf } from '../../../test/gate-record-fixtures.ts'
import { failureRunOf, gatePartOf } from '../../../test/tests-record-file.ts'
import { foldGateRecords } from './gate-ledger.ts'
import { TESTS_RECORD_SCHEMA } from './tests-record.constants.ts'
import { testsRecordFault } from './tests-record.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord, RecordedStep } from '../gate-records/gate-records.types.ts'
import type { TestsRecord, TestsRecordGate } from './tests-record.types.ts'

const HEAD_A = 'a'.repeat(40)
const HEAD_B = 'b'.repeat(40)
const TREE_A = '1'.repeat(64)
const TREE_B = '2'.repeat(64)
const KEY = '|node| src/a.test.ts'
const OTHER_KEY = '|node| src/b.test.ts'
const COUNTS = { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } }
const FAILED_COUNTS = { tests: { passed: 3, failed: 1, skipped: 0, total: 4 } }
const UNKNOWN = 'tests.json is not JSON'

/** A passed test step that ran `ranFiles`, choosing its tests as `selects`. */
function passedStep(params: { ranFiles: string[]; selects: 'all' | 'scoped' }): RecordedStep {
	return {
		name: 'tests',
		status: 'passed',
		counts: COUNTS,
		testStep: true,
		selects: params.selects,
		ranFiles: params.ranFiles,
	}
}

/** A failed scoped test step that ran and failed `KEY`, with one case. */
function failedStep(): RecordedStep {
	return {
		name: 'tests',
		status: 'failed',
		counts: FAILED_COUNTS,
		testStep: true,
		selects: 'scoped',
		ranFiles: [KEY],
		failingKeys: [KEY],
		failingCases: [`${KEY} > group > one`],
	}
}

/** A whole-suite pass of `KEY`. */
const WHOLE_SUITE = passedStep({ ranFiles: [KEY], selects: 'all' })

/** A gate record numbered `seq` at `at` on tree A (or B), holding `steps` after a passed check. */
function record(params: {
	seq: number
	at: string
	tree: 'A' | 'B'
	steps: RecordedStep[]
	mode?: 'fast' | 'full'
	reused?: GateRecord['reused']
}): GateRecord {
	return gateRecordOf({
		mode: params.mode ?? 'fast',
		seq: params.seq,
		at: params.at,
		head: params.tree === 'A' ? HEAD_A : HEAD_B,
		stateHash: params.tree === 'A' ? TREE_A : TREE_B,
		steps: [{ name: 'check', status: 'passed', counts: {} }, ...params.steps],
		...(params.reused && { reused: params.reused }),
	})
}

/** The run of `KEY`'s failure numbered `seq` at `at` on tree A (or B), fast. */
function failureOfKey(params: { seq: number; at: string; tree: 'A' | 'B' }) {
	return failureRunOf({
		key: KEY,
		cases: [`${KEY} > group > one`],
		mode: 'fast',
		head: params.tree === 'A' ? HEAD_A : HEAD_B,
		stateHash: params.tree === 'A' ? TREE_A : TREE_B,
		at: params.at,
		seq: params.seq,
	})
}

/** A part seeded over a damaged file at T15 on tree A, numbered 2, its unknown entry numbered 2. */
const SEEDED = gatePartOf({
	mode: null,
	seq: 2,
	at: 'T15',
	head: HEAD_A,
	stateHash: TREE_A,
	failures: [failureRunOf({ key: null, unknown: UNKNOWN, at: 'T15', seq: 2 })],
})

/** The part a whole-suite pass of tree A numbered `seq` that ran at `at` leaves, holding `failures`. */
function wholeSuitePartOf(params: {
	seq: number
	at: string
	failures: TestsRecordGate['failures']
}): TestsRecordGate {
	return gatePartOf({
		mode: 'full',
		seq: params.seq,
		at: params.at,
		head: HEAD_A,
		stateHash: TREE_A,
		...COUNTS,
		failures: params.failures,
	})
}

describe('foldGateRecords: records fold by number, a reused one speaks for its tree and its run', () => {
	it.each([
		{
			row: 'W-1',
			what: 'a pass of tree A (1), a failure of the key on tree B (2), then a reused pass of the run of A (3, replaying 1)',
			previous: gatePartOf({
				mode: 'fast',
				seq: 2,
				at: 'T11',
				head: HEAD_B,
				stateHash: TREE_B,
				...FAILED_COUNTS,
				failures: [failureOfKey({ seq: 2, at: 'T11', tree: 'B' })],
			}),
			records: [
				record({
					mode: 'full',
					seq: 3,
					at: 'T12',
					tree: 'A',
					steps: [WHOLE_SUITE],
					reused: { at: 'T10', head: HEAD_A, seq: 1 },
				}),
			],
			expected: wholeSuitePartOf({ seq: 3, at: 'T10', failures: [] }),
		},
		{
			row: 'W-2',
			what: 'a failure of the key on tree A (1), a pass of tree B leaving it out (3), then a reused pass of tree A replaying a run numbered 2 that ran at T09',
			previous: gatePartOf({
				mode: 'fast',
				seq: 1,
				at: 'T10',
				head: HEAD_A,
				stateHash: TREE_A,
				...FAILED_COUNTS,
				failures: [failureOfKey({ seq: 1, at: 'T10', tree: 'A' })],
			}),
			records: [
				record({
					seq: 3,
					at: 'T12',
					tree: 'B',
					steps: [passedStep({ ranFiles: [OTHER_KEY], selects: 'scoped' })],
				}),
				record({
					mode: 'full',
					seq: 4,
					at: 'T13',
					tree: 'A',
					steps: [WHOLE_SUITE],
					reused: { at: 'T09', head: HEAD_A, seq: 2 },
				}),
			],
			expected: wholeSuitePartOf({ seq: 4, at: 'T09', failures: [] }),
		},
		{
			row: 'W-3',
			what: 'a part seeded at 2, then a reused whole-suite pass replaying a run numbered 3',
			previous: SEEDED,
			records: [
				record({
					mode: 'full',
					seq: 4,
					at: 'T16',
					tree: 'A',
					steps: [WHOLE_SUITE],
					reused: { at: 'T13', head: HEAD_A, seq: 3 },
				}),
			],
			expected: wholeSuitePartOf({ seq: 4, at: 'T13', failures: [] }),
		},
		{
			row: 'W-3b',
			what: 'a part seeded at 2, then a reused whole-suite pass replaying a run numbered 1',
			previous: SEEDED,
			records: [
				record({
					mode: 'full',
					seq: 4,
					at: 'T17',
					tree: 'A',
					steps: [WHOLE_SUITE],
					reused: { at: 'T16', head: HEAD_A, seq: 1 },
				}),
			],
			expected: wholeSuitePartOf({ seq: 4, at: 'T16', failures: SEEDED.failures }),
		},
		{
			row: 'W-4',
			what: 'a part numbered 1, then a pass of tree A numbered 3 at T11 and a pass of tree B numbered 2 at T12 (the clock went back)',
			previous: gatePartOf({
				mode: 'fast',
				seq: 1,
				at: 'T10',
				head: HEAD_A,
				stateHash: TREE_A,
				...COUNTS,
			}),
			records: [
				record({
					seq: 3,
					at: 'T11',
					tree: 'A',
					steps: [passedStep({ ranFiles: [KEY], selects: 'scoped' })],
				}),
				record({
					seq: 2,
					at: 'T12',
					tree: 'B',
					steps: [passedStep({ ranFiles: [KEY], selects: 'scoped' })],
				}),
			],
			expected: gatePartOf({
				mode: 'fast',
				seq: 3,
				at: 'T11',
				head: HEAD_A,
				stateHash: TREE_A,
				...COUNTS,
			}),
		},
	])(
		'$row: $what -> the part the records numbered after it leave',
		({ previous, records, expected }) => {
			expect(foldGateRecords({ previous, records })).toEqual(expected)
		},
	)
})

describe('foldGateRecords: a record folds once', () => {
	it('W-7: guard: a record failing with no key named, folded, then folded again -> the part unchanged', () => {
		const nameless = record({
			seq: 5,
			at: 'T10',
			tree: 'A',
			steps: [{ ...failedStep(), failingKeys: undefined, failingCases: undefined }],
		})
		const once = foldGateRecords({ previous: undefined, records: [nameless] })

		expect(foldGateRecords({ previous: once, records: [nameless] })).toEqual(once)
	})

	it('W-7b: a record whose test steps all select the uncommitted work, folded into a part, then folded again -> the part takes its number, the second fold changes nothing', () => {
		const previous = gatePartOf({
			mode: 'full',
			seq: 1,
			at: 'T10',
			head: HEAD_A,
			stateHash: TREE_A,
			...COUNTS,
		})
		const uncommitted = record({
			seq: 2,
			at: 'T11',
			tree: 'B',
			steps: [{ ...failedStep(), selects: 'uncommitted' }],
		})

		const once = foldGateRecords({ previous, records: [uncommitted] })
		const twice = foldGateRecords({ previous: once, records: [uncommitted] })

		const expected = gatePartOf({
			...previous,
			seq: 2,
			at: 'T11',
			failures: [failureOfKey({ seq: 2, at: 'T11', tree: 'B' })],
		})
		expect({ once, twice }).toEqual({ once: expected, twice: expected })
	})
})

/** A record of the current schema holding `gate` as given (a field its writers always write may be missing). */
function recordWithGate(gate: Record<string, unknown>): TestsRecord {
	return { schema: TESTS_RECORD_SCHEMA, gate } as unknown as TestsRecord
}

/** A whole part on tree A numbered 1, as the writers write it. */
const NUMBERED_PART = gatePartOf({
	mode: 'fast',
	seq: 1,
	at: 'T10',
	head: HEAD_A,
	stateHash: TREE_A,
})

/** `entry` without its number. */
function unnumbered(entry: object): Record<string, unknown> {
	return Object.fromEntries(Object.entries(entry).filter(([field]) => field !== 'seq'))
}

describe('testsRecordFault: the part and every entry carry a number', () => {
	it.each([
		{ row: 'W-12', what: 'a part without seq', gate: unnumbered(NUMBERED_PART), field: 'seq' },
		{
			row: 'W-12',
			what: 'a named entry without seq',
			gate: {
				...NUMBERED_PART,
				failures: [unnumbered(failureOfKey({ seq: 1, at: 'T10', tree: 'A' }))],
			},
			field: 'failures',
		},
		{
			row: 'W-12',
			what: 'a nameless entry without seq',
			gate: {
				...NUMBERED_PART,
				failures: [
					unnumbered(
						failureRunOf({
							key: null,
							mode: 'fast',
							head: HEAD_A,
							stateHash: TREE_A,
							at: 'T10',
							ranFiles: [KEY],
							failed: 1,
						}),
					),
				],
			},
			field: 'failures',
		},
		{
			row: 'W-12',
			what: 'an unknown entry without seq',
			gate: {
				...NUMBERED_PART,
				mode: null,
				failures: [unnumbered(failureRunOf({ key: null, unknown: UNKNOWN, at: 'T10' }))],
			},
			field: 'failures',
		},
	])('$row: $what -> the field $field', ({ gate, field }) => {
		expect(testsRecordFault({ record: recordWithGate(gate) })).toBe(field)
	})
})
