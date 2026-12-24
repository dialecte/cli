/**
 * `outdatingFreezeOf` and a green older than the proof (design RDB-1a D4, the green-verb half of row 2.1): a green of
 * the case hash that comes before the proof red does not end the outdating, only one after it does.
 */
import {
	CASE_FILE,
	HELPER,
	HELPER_HASH,
	HELPER_HASH_EDITED,
	LEDGER_ROOT,
	T1,
	T1_GREEN,
	T1_SECOND_RED,
	T2,
} from '../../../test/outdating-freeze-ledger.constants.ts'
import { countedOf, freezeOf, receiptOf } from '../../../test/outdating-freeze-ledger.ts'
import { outdatingFreezeOf } from './case-status.ts'

import { describe, expect, it } from 'vitest'

const OUTDATING_FREEZE_GREEN_CASE_TIMEOUT = 5_000

describe(
	'outdatingFreezeOf: a green before the proof',
	{ timeout: OUTDATING_FREEZE_GREEN_CASE_TIMEOUT },
	() => {
		it('2.1 red, green, a second red with no cut, then a freeze of the helper at a new hash → that freeze (the green is older than the proof)', () => {
			const entries = [
				receiptOf({ kind: 'red', at: T1 }),
				freezeOf({ at: T1, files: { [HELPER]: HELPER_HASH } }),
				receiptOf({ kind: 'green', at: T1_GREEN }),
				receiptOf({ kind: 'red', at: T1_SECOND_RED }),
				freezeOf({ at: T1_SECOND_RED, files: { [HELPER]: HELPER_HASH } }),
				freezeOf({ at: T2, files: { [HELPER]: HELPER_HASH_EDITED } }),
			]
			const { counted, proof } = countedOf({ entries })

			expect(
				outdatingFreezeOf({
					root: LEDGER_ROOT,
					entries,
					counted,
					proof,
					file: CASE_FILE,
					dependencies: [HELPER],
				}),
			).toEqual({ index: 5, at: T2, files: [HELPER] })
		})
	},
)
