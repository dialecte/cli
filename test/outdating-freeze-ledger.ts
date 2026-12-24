/**
 * The builders of the synthetic ledgers of design RDB-1a D4 (row 2.1): a receipt of the one case, a freeze, and the
 * counted receipts and proof the way the read rule gives them, so the rows state ledgers and nothing else.
 */
import { countingReceipts } from '../src/lib/tdd/counting-receipts.ts'
import { PROOF_KINDS } from '../src/lib/tdd/tdd.constants.ts'
import {
	CASE_FILE,
	CASE_HASH,
	CASE_NAME,
	FILE_HASH,
	TEST_CASE,
} from './outdating-freeze-ledger.constants.ts'

import type { RetiredRed } from '../src/lib/tdd/retired-reds.types.ts'
import type { ReceiptFlag, ReceiptKind, TddFreeze, TddReceipt } from '../src/lib/tdd/tdd.types.ts'

/** A receipt of the case at `at`; its case hash is the case's unless `caseHash` says another. */
export function receiptOf(params: {
	kind: ReceiptKind
	at: string
	caseHash?: string
	flags?: ReceiptFlag[]
}): TddReceipt {
	return {
		...TEST_CASE,
		kind: params.kind,
		testFileHash: FILE_HASH,
		caseHash: params.caseHash ?? CASE_HASH,
		productionHash: 'production-hash',
		...(params.flags && { flags: params.flags }),
		at: params.at,
	}
}

/** A red run's freeze at `at`: the case's file at its first hash, and `files` (which may name the file again). */
export function freezeOf(params: { at: string; files: Record<string, string> }): TddFreeze {
	return { kind: 'freeze', files: { [CASE_FILE]: FILE_HASH, ...params.files }, at: params.at }
}

/** A retirement of the case whose cut is `through`. */
export function retirementOf(through: string): RetiredRed {
	return {
		case: `${CASE_FILE}::${CASE_NAME}`,
		redAt: through,
		through,
		reason: 'a wrong test form',
		by: 'person-a',
		at: through,
	}
}

/** The case's receipts that count and the last proof among them, for `entries` and the retirements `retired`. */
export function countedOf(params: {
	entries: Array<TddReceipt | TddFreeze>
	retired?: RetiredRed[]
}): { counted: TddReceipt[]; proof: TddReceipt } {
	const { counting } = countingReceipts({
		ledger: { version: 3, entries: params.entries },
		testCase: TEST_CASE,
		acceptances: [],
		revisions: [],
		retired: params.retired ?? [],
	})
	const proof = counting.filter((receipt) => PROOF_KINDS.includes(receipt.kind)).at(-1)
	if (!proof) throw new Error('the fixture ledger holds no counted proof')
	return { counted: counting, proof }
}
