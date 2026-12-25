import type { TddReceipt } from './tdd.types.ts'

/** A ledger file that is no JSON, and one of another version: the receipts in them are the person's to move aside. */
export const UNREADABLE_LEDGER = '{"version": 3, "entries": [\n'
export const OTHER_VERSION_LEDGER = '{"version": 99, "entries": []}\n'

export const RECEIPT: TddReceipt = {
	kind: 'red',
	file: 'src/add.test.ts',
	name: 'add > one plus two',
	project: '',
	testFileHash: 'test',
	caseHash: 'case',
	productionHash: 'tree',
	at: '2026-11-01T12:00:00.000Z',
}
