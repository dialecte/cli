/** The one reader of where a case stands: its status, proof and last run, from its ledger and declarations. */
import { caseStatusOf, isPassAt, outdatingFreezeOf } from './case-status.ts'
import { countingReceipts } from './counting-receipts.ts'
import { verifiedEntriesOf } from './lot-declaration.ts'
import { PASS_KINDS, PROOF_KINDS } from './tdd.constants.ts'

import type { CaseProof, ProofCurrent, ProofDeclarations } from './case-proof.types.ts'
import type { TddLedger, TddReceipt, TestCaseId } from './tdd.types.ts'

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
		lastRun: lastRunAt({ counting, testFileHash: current.testFileHash }),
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

/**
 * The case still owes its green on a red that counts: its own red, at its call text now, not outdated by a later freeze,
 * with no counted green since.
 *
 * @intent tell whether a case still stands on its red
 * @internal
 */
export function standsRed(params: { proof: CaseProof }): boolean {
	const { status, proof, counting, outdatedBy } = params.proof
	if (proof === undefined || status !== 'red' || outdatedBy !== undefined) return false
	// `outdatedBy` is undefined after a green too, while a later freeze turns the status back to red
	return !counting.slice(counting.indexOf(proof) + 1).some((receipt) => receipt.kind === 'green')
}

/**
 * The newest counting receipt taken at the test file as it is now, of a run that passed the case (`PASS_KINDS`) or
 * refused it; undefined when no run at these bytes of the file judged it. A receipt taken at other bytes of the file
 * (edited since, or edited then put back) proves nothing now.
 */
function lastRunAt(params: {
	counting: readonly TddReceipt[]
	testFileHash: string
}): TddReceipt | undefined {
	return params.counting
		.filter(
			(receipt) =>
				receipt.testFileHash === params.testFileHash &&
				(PASS_KINDS.includes(receipt.kind) || receipt.kind === 'refused'),
		)
		.at(-1)
}
