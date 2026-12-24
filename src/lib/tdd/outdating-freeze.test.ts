/**
 * `outdatingFreezeOf`: the first freeze after a case's proof red that froze its file or one of its dependencies at a
 * hash other than the one it held at the freeze before, no counted green of the proof's case hash following the
 * proof (design RDB-1a D4, row 2.1).
 */
import {
	CASE_FILE,
	FILE_HASH_EDITED,
	HELPER,
	HELPER_HASH,
	HELPER_HASH_EDITED,
	LEDGER_ROOT,
	OTHER_CASE_HASH,
	OTHER_HELPER,
	T1,
	T1_CUT,
	T1_GREEN,
	T1_SECOND_RED,
	T2,
	T3,
} from '../../../test/outdating-freeze-ledger.constants.ts'
import {
	countedOf,
	freezeOf,
	receiptOf,
	retirementOf,
} from '../../../test/outdating-freeze-ledger.ts'
import { outdatingFreezeOf } from './case-status.ts'

import { describe, expect, it } from 'vitest'

import type { RetiredRed } from './retired-reds.types.ts'
import type { OutdatingFreeze, TddFreeze, TddReceipt } from './tdd.types.ts'

const OUTDATING_FREEZE_CASE_TIMEOUT = 5_000

const RED_T1 = receiptOf({ kind: 'red', at: T1 })
const RED_T2 = receiptOf({ kind: 'red', at: T2 })
/** The red run that took the proof: it froze the file and the helper. */
const OWN_FREEZE = freezeOf({ at: T1, files: { [HELPER]: HELPER_HASH } })
const HELPER_EDITED_AT_T2 = freezeOf({ at: T2, files: { [HELPER]: HELPER_HASH_EDITED } })
const GREEN_AFTER_RED = receiptOf({ kind: 'green', at: T1_GREEN })

type Row = {
	row: string
	entries: Array<TddReceipt | TddFreeze>
	retired?: RetiredRed[]
	outdating: OutdatingFreeze | undefined
}

const ROWS: Row[] = [
	{
		row: 'the red and its own freeze → undefined',
		entries: [RED_T1, OWN_FREEZE],
		outdating: undefined,
	},
	{
		row: 'a later freeze of the helper at a new hash → that freeze',
		entries: [RED_T1, OWN_FREEZE, HELPER_EDITED_AT_T2],
		outdating: { index: 2, at: T2, files: [HELPER] },
	},
	{
		row: 'a later freeze of the case file itself at a new hash → that freeze',
		entries: [RED_T1, OWN_FREEZE, freezeOf({ at: T2, files: { [CASE_FILE]: FILE_HASH_EDITED } })],
		outdating: { index: 2, at: T2, files: [CASE_FILE] },
	},
	{
		row: 'a later freeze at the same hash → undefined',
		entries: [RED_T1, OWN_FREEZE, freezeOf({ at: T2, files: { [HELPER]: HELPER_HASH } })],
		outdating: undefined,
	},
	{
		row: 'a later freeze of a helper outside the dependencies → undefined',
		entries: [RED_T1, OWN_FREEZE, freezeOf({ at: T2, files: { [OTHER_HELPER]: 'other-hash' } })],
		outdating: undefined,
	},
	{
		row: 'a second red whose own freeze changed the helper → undefined (the proof is that red)',
		entries: [RED_T1, OWN_FREEZE, RED_T2, HELPER_EDITED_AT_T2],
		outdating: undefined,
	},
	{
		row: 'a green of the case hash after the red, then a freeze of the helper → undefined',
		entries: [RED_T1, OWN_FREEZE, GREEN_AFTER_RED, HELPER_EDITED_AT_T2],
		outdating: undefined,
	},
	{
		row: 'a green of another case hash after the red, then a freeze of the helper → that freeze',
		entries: [
			RED_T1,
			OWN_FREEZE,
			receiptOf({ kind: 'green', at: T1_GREEN, caseHash: OTHER_CASE_HASH }),
			HELPER_EDITED_AT_T2,
		],
		outdating: { index: 3, at: T2, files: [HELPER] },
	},
	{
		row: 'a freeze, then the helper put back at a later freeze → the first freeze',
		entries: [
			RED_T1,
			OWN_FREEZE,
			HELPER_EDITED_AT_T2,
			freezeOf({ at: T3, files: { [HELPER]: HELPER_HASH } }),
		],
		outdating: { index: 2, at: T2, files: [HELPER] },
	},
	{
		row: 'a freeze, then a green of the case hash after it → undefined',
		entries: [RED_T1, OWN_FREEZE, HELPER_EDITED_AT_T2, receiptOf({ kind: 'green', at: T3 })],
		outdating: undefined,
	},
	{
		row: 'a rollback green after the red does not count → the freeze after it',
		entries: [
			RED_T1,
			OWN_FREEZE,
			receiptOf({ kind: 'green', at: T1_GREEN, flags: ['rollback'] }),
			HELPER_EDITED_AT_T2,
		],
		outdating: { index: 3, at: T2, files: [HELPER] },
	},
	{
		row: 'a green cut by a retirement, then a second red and a freeze → the freeze after the second red',
		entries: [
			RED_T1,
			OWN_FREEZE,
			GREEN_AFTER_RED,
			receiptOf({ kind: 'red', at: T1_SECOND_RED }),
			freezeOf({ at: T1_SECOND_RED, files: { [HELPER]: HELPER_HASH } }),
			HELPER_EDITED_AT_T2,
		],
		retired: [retirementOf(T1_CUT)],
		outdating: { index: 5, at: T2, files: [HELPER] },
	},
]

describe(
	'outdatingFreezeOf: the freeze after a case’s red that its test code outlived',
	{ timeout: OUTDATING_FREEZE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('2.1 $row', ({ entries, retired, outdating }) => {
			const { counted, proof } = countedOf({ entries, retired })

			expect(
				outdatingFreezeOf({
					root: LEDGER_ROOT,
					entries,
					counted,
					proof,
					file: CASE_FILE,
					dependencies: [HELPER],
				}),
			).toEqual(outdating)
		})
	},
)
