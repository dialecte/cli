/**
 * `lotCarryOf` on the ledger an older judge wrote (design RDB-1a row 3.10): a red, a freeze of its helper at another
 * hash, a green after that freeze. The green stays a counted green of the source, so the case is carried as it is today.
 */
import {
	CASE_FILE,
	CASE_HASH,
	FILE_HASH,
	HELPER,
	HELPER_HASH,
	HELPER_HASH_EDITED,
	LEDGER_ROOT,
	T1,
	T2,
	T3,
	TEST_CASE,
} from '../../../test/outdating-freeze-ledger.constants.ts'
import { freezeOf, receiptOf } from '../../../test/outdating-freeze-ledger.ts'
import { lotCarryOf } from './carry-over.ts'

import { describe, expect, it } from 'vitest'

import type { LotCarryParams } from './carry-over.types.ts'

const CARRY_CASE_TIMEOUT = 5_000

const SOURCE_LOT = '0005-repo-source'
const BASE = 'b0'.repeat(20)
const BASE_NOW = 'c1'.repeat(20)
const GREEN_STATE = 'production-hash'
const PRODUCTION_FILE = 'src/sum.ts'
const PRODUCTION_SHA = 'f'.repeat(64)

const RED = receiptOf({ kind: 'red', at: T1 })

function olderJudgeLedgerParams(): LotCarryParams {
	return {
		carry: {
			from: SOURCE_LOT,
			ledger: {
				version: 3,
				entries: [
					RED,
					freezeOf({ at: T1, files: { [HELPER]: HELPER_HASH } }),
					freezeOf({ at: T2, files: { [HELPER]: HELPER_HASH_EDITED } }),
					receiptOf({ kind: 'green', at: T3 }),
				],
				production: { [BASE]: { [GREEN_STATE]: { [PRODUCTION_FILE]: PRODUCTION_SHA } } },
			},
			acceptances: [],
			revisions: [],
		},
		root: LEDGER_ROOT,
		testCase: TEST_CASE,
		conftests: [],
		caseHash: CASE_HASH,
		testFileHash: FILE_HASH,
		dependencies: [HELPER],
		hashNow: (file) => ({ [CASE_FILE]: FILE_HASH, [HELPER]: HELPER_HASH_EDITED })[file],
		production: { hash: 'now', base: BASE_NOW, files: { [PRODUCTION_FILE]: PRODUCTION_SHA } },
		readBaseBlob: () => undefined,
		isBaseReadable: () => true,
	}
}

describe('lotCarryOf: a green written over a freeze', { timeout: CARRY_CASE_TIMEOUT }, () => {
	it('3.10 red, a freeze of the helper, a green → the red is carried, as before the outdated-red rule', () => {
		expect(lotCarryOf(olderJudgeLedgerParams())).toMatchObject({
			kind: 'carry',
			red: RED,
			lot: SOURCE_LOT,
		})
	})
})
