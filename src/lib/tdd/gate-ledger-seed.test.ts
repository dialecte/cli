/**
 * The gate part seeded over a `tests.json` that did not read: numbered at the highest of the worktree's current records,
 * its unknown entry at the counter or that highest, whichever is higher; that record folded into it only when it tested
 * something, and never answering the entry it seeds.
 */
import { gateRecordOf } from '../../../test/gate-record-fixtures.ts'
import { failureRunOf, gatePartOf } from '../../../test/tests-record-file.ts'
import { seededGatePart } from './gate-ledger.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord, RecordedStep } from '../gate-records/gate-records.types.ts'

const HEAD_A = 'a'.repeat(40)
const HEAD_B = 'b'.repeat(40)
const TREE_A = '1'.repeat(64)
const TREE_B = '2'.repeat(64)
const KEY = '|node| src/a.test.ts'
const COUNTS = { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } }
const WHY = 'tests.json is not JSON'
/** The caller's own tree and time, on tree B. */
const OWN = { at: 'T09', head: HEAD_B, stateHash: TREE_B }

/** A passed test step of `KEY`, choosing its tests as `selects`. */
function passedStep(selects: 'all' | 'scoped'): RecordedStep {
	return {
		name: 'tests',
		status: 'passed',
		counts: COUNTS,
		testStep: true,
		selects,
		ranFiles: [KEY],
	}
}

/** A gate record of `mode` numbered `seq` at `at` on tree A (or B), holding `steps` after a passed check. */
function record(params: {
	mode: 'fast' | 'full'
	seq: number
	at: string
	tree: 'A' | 'B'
	steps: RecordedStep[]
}): GateRecord {
	return gateRecordOf({
		mode: params.mode,
		seq: params.seq,
		at: params.at,
		head: params.tree === 'A' ? HEAD_A : HEAD_B,
		stateHash: params.tree === 'A' ? TREE_A : TREE_B,
		steps: [{ name: 'check', status: 'passed', counts: {} }, ...params.steps],
	})
}

/** The seed's unknown entry numbered `seq`, at T12: the time of the record numbered 12. */
function unknownAt(seq: number) {
	return failureRunOf({ key: null, unknown: WHY, at: 'T12', seq })
}

describe('seededGatePart: the one seed rule', () => {
	it.each([
		{
			what: 'a whole-suite full pass numbered 12, the counter at 12',
			records: [
				record({ mode: 'full', seq: 12, at: 'T12', tree: 'A', steps: [passedStep('all')] }),
			],
			counter: 12,
			expected: gatePartOf({
				mode: 'full',
				seq: 12,
				at: 'T12',
				head: HEAD_A,
				stateHash: TREE_A,
				...COUNTS,
				failures: [unknownAt(12)],
			}),
			why: 'the pass folds, and it never clears the entry it seeds: the run numbered 12 is not after it',
		},
		{
			what: 'a full pass numbered 11 on B and a scoped fast pass numbered 12 on A, the counter at 10',
			records: [
				record({ mode: 'full', seq: 11, at: 'T11', tree: 'B', steps: [passedStep('all')] }),
				record({ mode: 'fast', seq: 12, at: 'T12', tree: 'A', steps: [passedStep('scoped')] }),
			],
			counter: 10,
			expected: gatePartOf({
				mode: 'fast',
				seq: 12,
				at: 'T12',
				head: HEAD_A,
				stateHash: TREE_A,
				...COUNTS,
				failures: [unknownAt(12)],
			}),
			why: 'the entry at the highest record, never below it',
		},
	])('$what -> numbered 12, its entry open at 12 ($why)', ({ records, counter, expected }) => {
		expect(seededGatePart({ why: WHY, records, own: OWN, counter })).toEqual(expected)
	})

	it('a fast record numbered 12 that ran a check only, the counter at 14 -> numbered 12, its entry open at 14 (it tested nothing: not folded, its tree and time kept)', () => {
		const records = [record({ mode: 'fast', seq: 12, at: 'T12', tree: 'A', steps: [] })]

		expect(seededGatePart({ why: WHY, records, own: OWN, counter: 14 })).toEqual(
			gatePartOf({
				mode: null,
				seq: 12,
				at: 'T12',
				head: HEAD_A,
				stateHash: TREE_A,
				failures: [unknownAt(14)],
			}),
		)
	})
})
