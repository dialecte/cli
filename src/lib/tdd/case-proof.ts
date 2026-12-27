/** The one reader of where a case stands: its status, proof and last run, from its ledger and declarations. */
import { caseStatusOf, isPassAt, lastRunOf, outdatingFreezeOf } from './case-status.ts'
import { countingReceipts } from './counting-receipts.ts'
import { verifiedEntriesOf } from './lot-declaration.ts'
import { PROOF_KINDS } from './tdd.constants.ts'

import type { CaseProof, ProofCurrent, ProofDeclarations } from './case-proof.types.ts'
import type { TddLedger, TestCaseId } from './tdd.types.ts'

/**
 * Where the case stands, read once: the only answer to "is this case proven".
 *
 * @intent read where a case stands
 * @internal
 */
export function caseProofOf(params: {
	/** The package root: which frozen file is a test file and which a helper (`isTestFile`). */
	root: string
	ledger: TddLedger
	testCase: TestCaseId
	current: ProofCurrent
	declared: ProofDeclarations
}): CaseProof {
	const { root, ledger, testCase, current, declared } = params
	const verified = {
		ledger,
		testCase,
		acceptances: verifiedEntriesOf(declared.acceptances),
		revisions: verifiedEntriesOf(declared.revisions),
		retired: declared.retired,
	}
	const { counting, skipped } = countingReceipts(verified)
	const shown = countingReceipts({ ...declared, ledger, testCase })
	const proof = counting.filter((receipt) => PROOF_KINDS.includes(receipt.kind)).at(-1)
	return {
		status: caseStatusOf({ ...verified, ...current, root }),
		proof,
		lastRun: lastRunOf({ ...verified, testFileHash: current.testFileHash }),
		counting,
		skipped,
		shownCounting: shown.counting,
		shownSkipped: shown.skipped,
		outdatedBy:
			proof?.kind === 'red' && proof.caseHash === current.caseHash
				? outdatingFreezeOf({
						root,
						entries: ledger.entries,
						counted: counting,
						proof,
						file: testCase.file,
						dependencies: current.dependencies,
					})
				: undefined,
	}
}

/**
 * The case's last run at its test file now passed it at `productionHash`.
 *
 * @intent tell whether a case is proven passing at a production
 * @internal
 */
export function isProvenAt(params: { proof: CaseProof; productionHash: string }): boolean {
	return isPassAt({ lastRun: params.proof.lastRun, productionHash: params.productionHash })
}
