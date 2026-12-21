import type { CaseStatus, ReceiptKind, TddReceipt } from '../src/lib/tdd/tdd.types.ts'

/** What a row says of a receipt: the rest is filled by the builder. */
export type ReceiptParams = {
	kind: ReceiptKind
	file: string
	name: string
	at: string
	testFileHash: string
	caseHash: string
	project?: string
	productionHash?: string
	reason?: string
	flags?: TddReceipt['flags']
}

/** What a row says of a freeze entry. */
export type FreezeParams = { file: string; hash: string; at: string }

/** What a row says of a case line. */
export type CaseLineParams = {
	file: string
	name: string
	status: CaseStatus
	project?: string
	notes?: string[]
}
