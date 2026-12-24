import { movedEntryUseOf } from './moved-entry-use.ts'

import { describe, expect, it } from 'vitest'

import type { MovedEntryUse, MovedUseCase } from './moved-entry-use.types.ts'
import type { LotMovedEntry, ReceiptFlag, TddLedger } from './tdd.types.ts'

const FROM_FILE = 'a.test.ts'
const TO_FILE = 'b.test.ts'
const SOURCE = { file: FROM_FILE, name: 'a > one', project: '' }
const TARGET = { file: TO_FILE, name: 'a > two', project: '' }
const ENTRY: LotMovedEntry = {
	from: `${FROM_FILE}::${SOURCE.name}`,
	to: `${TO_FILE}::${TARGET.name}`,
	reason: 'renamed',
}

type Red = { of: typeof SOURCE; caseHash: string; flags?: ReceiptFlag[] }

/** A ledger of counting red receipts, in order. */
function ledgerOf(reds: Red[]): TddLedger {
	return {
		version: 3,
		entries: reds.map((red) => ({
			kind: 'red',
			...red.of,
			testFileHash: 'f',
			caseHash: red.caseHash,
			productionHash: 'p',
			at: '2026-12-20T00:00:00.000Z',
			...(red.flags && { flags: red.flags }),
		})),
	}
}

/** The use of `ENTRY` over a ledger, the target's cases listed with the hash they have now. */
function useOf(params: {
	reds: Red[]
	cases: MovedUseCase[]
	files?: { file: string; movedFile?: boolean }[]
}): MovedEntryUse {
	return movedEntryUseOf({
		entry: ENTRY,
		ledger: ledgerOf(params.reds),
		cases: params.cases,
		files: params.files ?? params.cases.map(({ file }) => ({ file })),
		acceptances: [],
		revisions: [],
		retired: [],
	})
}

describe('the use of a moved entry', () => {
	it('each shape of ledger and listed target → its use: carries, superseded, in-use or unused', () => {
		const uses = {
			carried: useOf({
				reds: [
					{ of: SOURCE, caseHash: 'c1' },
					{ of: TARGET, caseHash: 'c1', flags: ['moved'] },
				],
				cases: [{ ...TARGET, caseHash: 'c1' }],
			}),
			movedFileNoRed: useOf({
				reds: [],
				cases: [{ ...TARGET, caseHash: 'c1', movedFile: true }],
			}),
			movedFileWithSourceRed: useOf({
				reds: [{ of: SOURCE, caseHash: 'c1' }],
				cases: [{ ...TARGET, caseHash: 'c9', movedFile: true }],
			}),
			superseded: useOf({
				reds: [
					{ of: SOURCE, caseHash: 'c1' },
					{ of: TARGET, caseHash: 'c2' },
				],
				cases: [{ ...TARGET, caseHash: 'c2' }],
			}),
			targetOwnRedChangedAfter: useOf({
				reds: [
					{ of: SOURCE, caseHash: 'c1' },
					{ of: TARGET, caseHash: 'c2' },
				],
				cases: [{ ...TARGET, caseHash: 'c3' }],
			}),
			staleFlag: useOf({
				reds: [
					{ of: SOURCE, caseHash: 'c1' },
					{ of: TARGET, caseHash: 'c2', flags: ['moved'] },
				],
				cases: [{ ...TARGET, caseHash: 'c3' }],
			}),
			sourceRedChangedAfterTargetMatchedIt: useOf({
				reds: [
					{ of: SOURCE, caseHash: 'c1' },
					{ of: SOURCE, caseHash: 'c5' },
				],
				cases: [{ ...TARGET, caseHash: 'c1' }],
			}),
			bothConditions: useOf({
				reds: [
					{ of: SOURCE, caseHash: 'c1' },
					{ of: TARGET, caseHash: 'c2' },
					{ of: TARGET, caseHash: 'c2', flags: ['moved'] },
				],
				cases: [{ ...TARGET, caseHash: 'c2' }],
			}),
			targetNotListed: useOf({ reds: [{ of: SOURCE, caseHash: 'c1' }], cases: [] }),
			sourceHoldsNoRed: useOf({
				reds: [{ of: TARGET, caseHash: 'c2' }],
				cases: [{ ...TARGET, caseHash: 'c2' }],
			}),
		}

		expect(uses).toEqual({
			carried: 'carries',
			movedFileNoRed: 'unused',
			movedFileWithSourceRed: 'carries',
			superseded: 'superseded',
			targetOwnRedChangedAfter: 'in-use',
			staleFlag: 'in-use',
			sourceRedChangedAfterTargetMatchedIt: 'in-use',
			bothConditions: 'carries',
			targetNotListed: 'in-use',
			sourceHoldsNoRed: 'unused',
		})
	})
})
