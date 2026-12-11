/** The receipts, ledger and store lines of the one case the evidence and standing rows build their shapes from. */
import {
	ACCEPT_AT,
	ACCEPT_REASON,
	CONFIRMED_AT,
	FILE_HASH,
	LABEL,
	PERSON,
	PRODUCTION_HASH,
	RED_AT,
	TEST_CASE,
} from './accept-standing-fixtures.constants.ts'

import type { AcceptStoreLine } from '../src/lib/tdd/accept-evidence.types.ts'
import type { ReceiptFlag, TddLedger, TddReceipt } from '../src/lib/tdd/tdd.types.ts'

/** A receipt of the case of `kind` at `caseHash`. */
export function receiptOf(params: {
	kind: TddReceipt['kind']
	caseHash: string
	at: string
	reason?: string
	flags?: ReceiptFlag[]
	onLotBase?: true
}): TddReceipt {
	return {
		...TEST_CASE,
		kind: params.kind,
		testFileHash: FILE_HASH,
		caseHash: params.caseHash,
		productionHash: PRODUCTION_HASH,
		at: params.at,
		...(params.reason !== undefined && { reason: params.reason }),
		...(params.flags && { flags: params.flags }),
		...(params.onLotBase && { onLotBase: true as const }),
		...(params.kind === 'red' && { message: 'expected 3, got 0' }),
	}
}

export function ledgerOf(receipts: TddReceipt[]): TddLedger {
	return { version: 3, entries: receipts }
}

/** An accept line of the store for the case at `caseHash` and `fileHash`. */
export function acceptLineOf(params: {
	evidence: 'base' | 'person' | `round-${number}`
	caseHash: string
	fileHash?: string
}): AcceptStoreLine {
	return {
		kind: 'accept',
		package: '',
		case: LABEL,
		caseHash: params.caseHash,
		fileHash: params.fileHash ?? FILE_HASH,
		evidence: params.evidence,
		reason: ACCEPT_REASON,
		at: ACCEPT_AT,
		...(params.evidence === 'person' && { by: PERSON }),
		...(params.evidence.startsWith('round-') && {
			red: { at: RED_AT, productionHash: PRODUCTION_HASH, base: 'f'.repeat(40) },
		}),
	}
}

/** The `confirmed` line a red appends for the case at `caseHash` and `fileHash`. */
export function confirmedLineOf(params: { caseHash: string; fileHash: string }): AcceptStoreLine {
	return {
		kind: 'confirmed',
		package: '',
		case: LABEL,
		caseHash: params.caseHash,
		fileHash: params.fileHash,
		at: CONFIRMED_AT,
	}
}
