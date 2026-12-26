/** The one reading of a case's verdict on the lot base: the newest marked refusal at the case hash asked for. */
import {
	NOW_HASH,
	OTHER_HASH,
	TEST_CASE,
} from '../../../test/accept-standing-fixtures.constants.ts'
import { ledgerOf, receiptOf } from '../../../test/accept-standing-fixtures.ts'
import { lastBaseVerdictOf } from './accept-evidence.ts'

import { describe, expect, it } from 'vitest'

import type { TddReceipt } from './tdd.types.ts'

const EARLIER_AT = '2026-11-21T10:00:00.000Z'
const LATER_AT = '2026-11-22T10:00:00.000Z'

type Row = {
	row: string
	receipts: TddReceipt[]
	expected: string | undefined
}

/** A refusal of the case, marked as the lot base's verdict unless `unmarked`. */
function refusalOf(params: { caseHash: string; at: string; unmarked?: true }): TddReceipt {
	const { caseHash, at, unmarked } = params
	return receiptOf({ kind: 'refused', caseHash, at, ...(!unmarked && { onLotBase: true }) })
}

describe('lastBaseVerdictOf', function () {
	it.each<Row>([
		{
			row: 'L1 two marked refusals at the hash: the newer',
			receipts: [
				refusalOf({ caseHash: NOW_HASH, at: EARLIER_AT }),
				refusalOf({ caseHash: NOW_HASH, at: LATER_AT }),
			],
			expected: '2026-11-22T10:00:00.000Z',
		},
		{
			row: 'L2 a marked refusal then an unmarked one: the marked one',
			receipts: [
				refusalOf({ caseHash: NOW_HASH, at: EARLIER_AT }),
				refusalOf({ caseHash: NOW_HASH, at: LATER_AT, unmarked: true }),
			],
			expected: '2026-11-21T10:00:00.000Z',
		},
		{
			row: 'L3 a marked refusal at another hash only: none',
			receipts: [refusalOf({ caseHash: OTHER_HASH, at: EARLIER_AT })],
			expected: undefined,
		},
		{
			row: 'L4 no marked refusal: none',
			receipts: [refusalOf({ caseHash: NOW_HASH, at: EARLIER_AT, unmarked: true })],
			expected: undefined,
		},
		{
			row: 'L5 a marked refusal at the hash, then a newer marked one at another hash: the one at the hash',
			receipts: [
				refusalOf({ caseHash: NOW_HASH, at: EARLIER_AT }),
				refusalOf({ caseHash: OTHER_HASH, at: LATER_AT }),
			],
			expected: '2026-11-21T10:00:00.000Z',
		},
	])('$row', function ({ receipts, expected }) {
		expect(
			lastBaseVerdictOf({ ledger: ledgerOf(receipts), testCase: TEST_CASE, caseHash: NOW_HASH })
				?.at,
		).toBe(expected)
	})
})
