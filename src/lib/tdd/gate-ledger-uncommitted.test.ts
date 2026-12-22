/**
 * The gate part's ledger and a run of a changed-only step the gate could not rebase onto the lot base (`selects:
 * 'uncommitted'`): it opens and clears failures, and is never the part's summary.
 */
import { gateRecordOf, seqFromAt } from '../../../test/gate-record-fixtures.ts'
import { failureRunOf, gatePartOf } from '../../../test/tests-record-file.ts'
import { foldGateRecords } from './gate-ledger.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord, RecordedStep } from '../gate-records/gate-records.types.ts'
import type { TestFailure, TestsRecordGate } from './tests-record.types.ts'

const HEAD_A = 'a'.repeat(40)
const HEAD_B = 'b'.repeat(40)
const TREE_A = '1'.repeat(64)
const TREE_B = '2'.repeat(64)
const EARLIER = '2026-12-01T10:00:00.000Z'
const LATER = '2026-12-01T11:00:00.000Z'
const EARLIER_SEQ = seqFromAt(EARLIER)
const LATER_SEQ = seqFromAt(LATER)
const KEY = '|node| src/a.test.ts'
const PART_COUNTS = { tests: { passed: 9, failed: 0, skipped: 0, total: 9 } }
const PART_FILES = { testFiles: { passed: 3, failed: 0, total: 3 } }
const RUN_COUNTS = { tests: { passed: 2, failed: 0, skipped: 0, total: 2 } }
const FAILED_COUNTS = { tests: { passed: 1, failed: 1, skipped: 0, total: 2 } }

/** The part of an earlier whole run on tree A, holding `failures`. */
function partOf(params: { failures?: TestsRecordGate['failures'] } = {}): TestsRecordGate {
	return gatePartOf({
		mode: 'full',
		seq: EARLIER_SEQ,
		at: EARLIER,
		head: HEAD_A,
		stateHash: TREE_A,
		...PART_COUNTS,
		...PART_FILES,
		failures: params.failures ?? [],
	})
}

/** A test step of a run the gate could not rebase: it ran `ranFiles`, choosing the uncommitted work only. */
function uncommittedStep(params: {
	status: 'passed' | 'failed'
	ranFiles: string[]
}): RecordedStep {
	const failed = params.status === 'failed'
	return {
		name: 'unit',
		status: params.status,
		counts: failed ? FAILED_COUNTS : RUN_COUNTS,
		testStep: true,
		selects: 'uncommitted',
		ranFiles: params.ranFiles,
		...(failed && {
			failingKeys: [KEY],
			failingCases: [`${KEY} > group > one`],
		}),
	}
}

/** A test step of a run rebased onto the lot base: a changed-only step that ran `ranFiles` and counted them. */
function rebasedStep(params: { ranFiles: string[] }): RecordedStep {
	return {
		name: 'rebased',
		status: 'passed',
		counts: { tests: { passed: 5, failed: 0, skipped: 0, total: 5 } },
		testStep: true,
		selects: 'changed',
		ranFiles: params.ranFiles,
	}
}

/** A fast record at `LATER` on tree B holding `steps` after a passed check. */
function recordOf(steps: RecordedStep[]): GateRecord {
	return gateRecordOf({
		mode: 'fast',
		at: LATER,
		head: HEAD_B,
		stateHash: TREE_B,
		steps: [{ name: 'check', status: 'passed', counts: {} }, ...steps],
	})
}

const FAILURE_OF_RECORD: TestFailure = failureRunOf({
	key: KEY,
	cases: [`${KEY} > group > one`],
	mode: 'fast',
	head: HEAD_B,
	stateHash: TREE_B,
	at: LATER,
	seq: LATER_SEQ,
})

describe('foldGateRecords: a run of a step the gate could not rebase (selects uncommitted)', () => {
	it.each([
		{
			name: 'L-1 passed, clearing nothing, an earlier part → the earlier summary stands, only the time moves',
			previous: partOf(),
			steps: [uncommittedStep({ status: 'passed', ranFiles: ['src/b.test.ts'] })],
			expected: { ...partOf(), at: LATER, seq: LATER_SEQ },
		},
		{
			name: 'L-1 passed, no earlier part → no part',
			previous: undefined,
			steps: [uncommittedStep({ status: 'passed', ranFiles: ['src/b.test.ts'] })],
			expected: undefined,
		},
		{
			name: 'L-2 failed, an earlier part → its failure opens, the earlier summary stands',
			previous: partOf(),
			steps: [uncommittedStep({ status: 'failed', ranFiles: [KEY] })],
			expected: { ...partOf(), at: LATER, seq: LATER_SEQ, failures: [FAILURE_OF_RECORD] },
		},
		{
			name: 'L-2 failed, no earlier part → a part holding the failure, the run mode, head and tree, no counts',
			previous: undefined,
			steps: [uncommittedStep({ status: 'failed', ranFiles: [KEY] })],
			expected: {
				mode: 'fast',
				seq: LATER_SEQ,
				at: LATER,
				head: HEAD_B,
				stateHash: TREE_B,
				failures: [FAILURE_OF_RECORD],
			},
		},
		{
			name: 'L-3 the key open, then a passed run of it → the key clears, the earlier summary stands',
			previous: partOf({ failures: [{ ...FAILURE_OF_RECORD, at: EARLIER, seq: EARLIER_SEQ }] }),
			steps: [uncommittedStep({ status: 'passed', ranFiles: [KEY] })],
			expected: { ...partOf(), at: LATER, seq: LATER_SEQ },
		},
		{
			name: 'L-4 an uncommitted counting step listed first and a rebased one → the counts are the rebased step’s',
			previous: partOf(),
			steps: [
				uncommittedStep({ status: 'passed', ranFiles: [KEY] }),
				rebasedStep({ ranFiles: ['src/c.test.ts'] }),
			],
			expected: {
				mode: 'fast',
				seq: LATER_SEQ,
				at: LATER,
				head: HEAD_B,
				stateHash: TREE_B,
				tests: { passed: 5, failed: 0, skipped: 0, total: 5 },
				failures: [],
			},
		},
	])('$name', ({ previous, steps, expected }) => {
		expect(foldGateRecords({ previous, records: [recordOf(steps)] })).toEqual(expected)
	})
})
