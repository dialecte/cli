/** The cases a re-judge runs: no red, the last verdict on the lot base at the case's text now. */
import {
	LABEL,
	NOW_HASH,
	OTHER_HASH,
	TEST_CASE,
} from '../../../test/accept-standing-fixtures.constants.ts'
import { ledgerOf, receiptOf } from '../../../test/accept-standing-fixtures.ts'
import { baseEvidenceCasesOf } from './base-rejudge.ts'

import { describe, expect, it } from 'vitest'

import type { RetiredRed } from './retired-reds.types.ts'
import type { TddReceipt } from './tdd.types.ts'

const FIRST_AT = '2026-11-21T10:00:00.000Z'
const SECOND_AT = '2026-11-22T10:00:00.000Z'
const RETIRED_AT = '2026-11-23T10:00:00.000Z'
const AFTER_RETIREMENT_AT = '2026-11-24T10:00:00.000Z'

const PASSED = 'it ran green and passes on the lot base: existing behaviour'
const AFTER_CODE = 'it ran green and fails on the lot base: written after the code'
const ROUTED =
	"it ran green: this test proves nothing yet; the lot base cannot judge it: its file does not load; the base cannot run it: in a test-writer station (lot station my-lot start test-writer --step <n>): lot revised 'src/add.test.ts::adds' <reason>, then tdd red records it revised"
const REVISED_PASS =
	'passes on the base too: the revision proves nothing; prove it red or accept it: lot accept <case> <reason>'

const RETIREMENT: RetiredRed = {
	case: LABEL,
	redAt: SECOND_AT,
	through: SECOND_AT,
	reason: 'the red was wrong',
	by: 'person-a',
	at: RETIRED_AT,
}

type Row = {
	row: string
	receipts: TddReceipt[]
	retired?: RetiredRed[]
	expected: { case: string; shape: string; was: string }[]
}

/** A refusal of the case that a run on the lot base gave, at the case hash now unless another is given. */
function verdictOf(reason: string, caseHash: string = NOW_HASH): TddReceipt {
	return receiptOf({ kind: 'refused', caseHash, at: FIRST_AT, reason, onLotBase: true })
}

const RED = receiptOf({ kind: 'red', caseHash: NOW_HASH, at: SECOND_AT })
/** The marked pass of a run on the lot base, its time left to the row. */
const LATER_PASS = { kind: 'refused', caseHash: NOW_HASH, reason: PASSED, onLotBase: true } as const

describe('baseEvidenceCasesOf', function () {
	it.each<Row>([
		{
			row: 'C1 a marked pass of the ran-green map: ran green, passes',
			receipts: [verdictOf(PASSED)],
			expected: [{ case: LABEL, shape: 'ran green', was: 'passes' }],
		},
		{
			row: 'C2 a marked "written after the code": ran green, fails',
			receipts: [verdictOf(AFTER_CODE)],
			expected: [{ case: LABEL, shape: 'ran green', was: 'fails' }],
		},
		{
			row: 'C3 a marked cannot-judge ending with the exact-entry route: ran green, cannot judge',
			receipts: [verdictOf(ROUTED)],
			expected: [{ case: LABEL, shape: 'ran green', was: 'cannot judge' }],
		},
		{
			row: 'C4 a marked pass then a red: absent',
			receipts: [verdictOf(PASSED), RED],
			expected: [],
		},
		{
			row: 'C5 a marked pass and a red retired after it: the case owes its proof anew, not re-judged',
			receipts: [verdictOf(PASSED), RED],
			retired: [RETIREMENT],
			expected: [],
		},
		{
			row: 'a marked pass recorded after the red was retired: judged again',
			receipts: [verdictOf(PASSED), RED, receiptOf({ ...LATER_PASS, at: AFTER_RETIREMENT_AT })],
			retired: [RETIREMENT],
			expected: [{ case: LABEL, shape: 'ran green', was: 'passes' }],
		},
		{
			row: 'C6 a marked pass at an older case hash: absent',
			receipts: [verdictOf(PASSED, OTHER_HASH)],
			expected: [],
		},
		{
			row: 'C7 an unmarked refusal only: absent',
			receipts: [receiptOf({ kind: 'refused', caseHash: NOW_HASH, at: FIRST_AT, reason: PASSED })],
			expected: [],
		},
		{
			row: 'C8 a marked pass of a revised case with no red: revised, passes',
			receipts: [verdictOf(REVISED_PASS)],
			expected: [{ case: LABEL, shape: 'revised', was: 'passes' }],
		},
	])('$row', function (row) {
		// the call inside expect: the stub's throw is then an assertion's, as for every act here
		expect(
			baseEvidenceCasesOf({
				ledger: ledgerOf(row.receipts),
				retired: row.retired ?? [],
				hashes: new Map([[LABEL, { testCase: TEST_CASE, caseHash: NOW_HASH }]]),
			}).map(({ testCase, shape, was }) => ({
				case: `${testCase.file}::${testCase.name}`,
				shape,
				was,
			})),
		).toEqual(row.expected)
	})
})
