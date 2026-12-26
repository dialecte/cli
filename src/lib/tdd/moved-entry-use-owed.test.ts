/** The labels an `in-use` `moved` entry leaves owed: every source of its chain, not only its own. */
import {
	CASE_A,
	CASE_B,
	CASE_C,
	LABEL_A,
	LABEL_B,
	MOVE_A_TO_B,
	MOVE_B_TO_C,
} from '../../../test/accept-chain.constants.ts'
import { movedEntryReadsOf } from './moved-entry-use.ts'

import { describe, expect, it } from 'vitest'

import type { TddLedger, TestCaseId } from './tdd.types.ts'

/** A counting red of `testCase` at `caseHash`. */
function redOf(params: { testCase: TestCaseId; caseHash: string }) {
	return {
		kind: 'red' as const,
		...params.testCase,
		testFileHash: 'f',
		caseHash: params.caseHash,
		productionHash: 'p',
		at: '2026-12-20T00:00:00.000Z',
	}
}

describe('movedEntryReadsOf, owed labels', () => {
	it('A→B→C, A and B hold reds C does not carry → the entry B→C owes B and A, the source of its chain', () => {
		const ledger: TddLedger = {
			version: 3,
			entries: [
				redOf({ testCase: CASE_A, caseHash: 'c1' }),
				redOf({ testCase: CASE_B, caseHash: 'c2' }),
			],
		}

		const reads = movedEntryReadsOf({
			moves: [MOVE_B_TO_C],
			entries: [MOVE_A_TO_B, MOVE_B_TO_C],
			ledger,
			cases: [{ ...CASE_C, caseHash: 'c9' }],
			files: [{ file: CASE_C.file }],
			acceptances: [],
			revisions: [],
			retired: [],
			judged: () => true,
		})

		expect(reads).toEqual([
			{ entry: MOVE_B_TO_C, use: 'in-use', retiredLabels: [], owedLabels: [LABEL_B, LABEL_A] },
		])
	})
})
