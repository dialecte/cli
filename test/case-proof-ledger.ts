/** Reads the proof of the one case of a synthetic ledger, and states the proof a row expects. */
import { caseProofOf } from '../src/lib/tdd/case-proof.ts'
import {
	CASE_HASH,
	FILE_HASH,
	HELPER,
	LEDGER_ROOT,
	TEST_CASE,
} from './outdating-freeze-ledger.constants.ts'

import type { CaseProof, ProofDeclarations } from '../src/lib/tdd/case-proof.types.ts'
import type { TddEntry } from '../src/lib/tdd/tdd.types.ts'

/** `caseProofOf` over `entries`, the case at its first file hash and depending on the helper. */
export function proofOfLedger(params: {
	entries: TddEntry[]
	declared?: Partial<ProofDeclarations>
	/** The case's hash now, when it is no longer the one its receipts hold. */
	caseHash?: string
}): CaseProof {
	return caseProofOf({
		root: LEDGER_ROOT,
		ledger: { version: 3, entries: params.entries },
		testCase: TEST_CASE,
		current: {
			testFileHash: FILE_HASH,
			caseHash: params.caseHash ?? CASE_HASH,
			dependencies: [HELPER],
		},
		declared: { acceptances: [], revisions: [], retired: [], ...params.declared },
	})
}

/** The whole proof a row expects: what it does not name is missing or empty. */
export function expectedProofOf(params: Partial<CaseProof>): CaseProof {
	return {
		status: 'missing receipt',
		proof: undefined,
		lastRun: undefined,
		counting: [],
		skipped: [],
		shownCounting: [],
		shownSkipped: [],
		outdatedBy: undefined,
		...params,
	}
}
