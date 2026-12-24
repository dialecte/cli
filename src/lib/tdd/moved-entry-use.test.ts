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

type UseRow = {
	shape: string
	reds: Red[]
	cases: MovedUseCase[]
	use: MovedEntryUse
}

const USE_ROWS: UseRow[] = [
	{
		shape: 'a flagged red of the target at its hash now',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c1', flags: ['moved'] },
		],
		cases: [{ ...TARGET, caseHash: 'c1' }],
		use: 'carries',
	},
	{
		shape: 'a moved file whose source holds no red',
		reds: [],
		cases: [{ ...TARGET, caseHash: 'c1', movedFile: true }],
		use: 'unused',
	},
	{
		shape: 'a moved file whose source holds a red',
		reds: [{ of: SOURCE, caseHash: 'c1' }],
		cases: [{ ...TARGET, caseHash: 'c9', movedFile: true }],
		use: 'carries',
	},
	{
		shape:
			'a target at the very call the source red froze, no flag yet (the carry waits for tdd red)',
		reds: [{ of: SOURCE, caseHash: 'c1' }],
		cases: [{ ...TARGET, caseHash: 'c1' }],
		use: 'carries',
	},
	{
		shape: 'a target holding its own red at its hash now, no flag',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c2' },
		],
		cases: [{ ...TARGET, caseHash: 'c2' }],
		use: 'superseded',
	},
	{
		shape: 'a target whose own red changed after it',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c2' },
		],
		cases: [{ ...TARGET, caseHash: 'c3' }],
		use: 'in-use',
	},
	{
		shape: 'a stale moved flag on a case that changed',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c2', flags: ['moved'] },
		],
		cases: [{ ...TARGET, caseHash: 'c3' }],
		use: 'in-use',
	},
	{
		shape: 'a source red changed after the target matched the earlier one',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: SOURCE, caseHash: 'c5' },
		],
		cases: [{ ...TARGET, caseHash: 'c1' }],
		use: 'in-use',
	},
	{
		shape: 'both its own red and a flagged red at the hash now',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c2' },
			{ of: TARGET, caseHash: 'c2', flags: ['moved'] },
		],
		cases: [{ ...TARGET, caseHash: 'c2' }],
		use: 'carries',
	},
	{
		shape: 'a target the change does not list',
		reds: [{ of: SOURCE, caseHash: 'c1' }],
		cases: [],
		use: 'in-use',
	},
	{
		shape: 'a source that holds no red',
		reds: [{ of: TARGET, caseHash: 'c2' }],
		cases: [{ ...TARGET, caseHash: 'c2' }],
		use: 'unused',
	},
]

describe('the use of a moved entry', () => {
	it.each(USE_ROWS)('$shape → $use', (row) => {
		expect(useOf({ reds: row.reds, cases: row.cases })).toBe(row.use)
	})
})
