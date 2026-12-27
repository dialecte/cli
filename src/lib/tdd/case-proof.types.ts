import type { RetiredRed } from './retired-reds.types.ts'
import type {
	CaseStatus,
	DeclaredCaseEntry,
	OutdatingFreeze,
	SkippedReceipt,
	TddReceipt,
	TddState,
} from './tdd.types.ts'

/** What the lot declares about its cases now, as `caseProofOf` reads it. */
export type ProofDeclarations = {
	/** The lot file's `accept` entries, each read against the store at the run's case hashes (`readAcceptances`). */
	acceptances: readonly DeclaredCaseEntry[]
	/** The lot file's `revised` entries, each read against the store (`readRevisions`). */
	revisions: readonly DeclaredCaseEntry[]
	/** The person retirements (`readRetiredReds`); `[]` for another lot's ledger. */
	retired: readonly RetiredRed[]
}

/** The case as it is now. */
export type ProofCurrent = {
	/** The case's test file now (`hashTestCodeText`; a file moved with its bytes: its text's hash). */
	testFileHash: string
	caseHash: string
	/** The test code the file depends on; undefined: unknown, any changed helper counts. */
	dependencies?: readonly string[]
}

/** Where one case stands. */
export type CaseProof = {
	/** `caseStatusOf` over the verified entries: the seven status words. */
	status: CaseStatus
	/** The last counting receipt of a proof kind (`PROOF_KINDS`); undefined: none. */
	proof: TddReceipt | undefined
	/** The newest counting pass or refusal taken at the test file now. */
	lastRun: TddReceipt | undefined
	/** The read rule over the verified entries: red, green, the hook, carry-over. */
	counting: readonly TddReceipt[]
	skipped: readonly SkippedReceipt[]
	/** The read rule over every declared entry: what a case line shows and its notes read. */
	shownCounting: readonly TddReceipt[]
	shownSkipped: readonly SkippedReceipt[]
	/** The freeze that outdated the case's red (`outdatingFreezeOf`); undefined when its proof is no red of this version. */
	outdatedBy: OutdatingFreeze | undefined
}

/** The state of the change with each case's proof, keyed by its label. */
export type TddStateWithProofs = {
	state: TddState
	proofs: ReadonlyMap<string, CaseProof>
}
