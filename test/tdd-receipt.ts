/** Whole receipts, freezes, ledgers and case lines for the tests of the tdd notes: a row states only what differs. */
import { RECEIPT_PRODUCTION_HASH, RECEIPT_PROJECT } from './tdd-receipt.constants.ts'

import type {
	CaseStatusLine,
	TddEntry,
	TddFreeze,
	TddLedger,
	TddReceipt,
} from '../src/lib/tdd/tdd.types.ts'
import type { CaseLineParams, FreezeParams, ReceiptParams } from './tdd-receipt.types.ts'

/** A whole receipt: every required field filled. */
export function receiptOf(params: ReceiptParams): TddReceipt {
	return {
		file: params.file,
		name: params.name,
		project: params.project ?? RECEIPT_PROJECT,
		kind: params.kind,
		testFileHash: params.testFileHash,
		caseHash: params.caseHash,
		productionHash: params.productionHash ?? RECEIPT_PRODUCTION_HASH,
		at: params.at,
		...(params.reason !== undefined && { reason: params.reason }),
		...(params.flags && { flags: params.flags }),
	}
}

/** A whole freeze entry of one file. */
export function freezeOf(params: FreezeParams): TddFreeze {
	return { kind: 'freeze', files: { [params.file]: params.hash }, at: params.at }
}

/** A whole version-3 ledger. */
export function ledgerOf(entries: TddEntry[]): TddLedger {
	return { version: 3, entries }
}

/** A whole case line: no flags, the notes only when the row names them. */
export function caseLineOf(params: CaseLineParams): CaseStatusLine {
	return {
		file: params.file,
		name: params.name,
		project: params.project ?? RECEIPT_PROJECT,
		status: params.status,
		flags: [],
		...(params.notes && { notes: params.notes }),
	}
}
