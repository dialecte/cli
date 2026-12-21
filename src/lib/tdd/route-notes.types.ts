import type { CaseStatus, CaseStatusLine, TddLedger, TddReceipt, TestCaseId } from './tdd.types.ts'

/** What `notFrozenNoteOf` reads of one case line: the ledger, the case at its hashes now and its counting receipts. */
export type NotFrozenNoteParams = {
	ledger: TddLedger
	testCase: TestCaseId
	/** sha256 of the case's test file now. */
	testFileHash: string
	/** sha256 of the case's name and test call now. */
	caseHash: string
	status: CaseStatus
	/** The receipts of the case that count (`countingReceipts`). */
	counting: readonly TddReceipt[]
}

/** One changed test file and the kinds (case statuses or red judgements) its cases hold. */
export type ChangedTestFile = { file: string; kinds: readonly string[] }

/** What `acceptedOnlyHelpersOf` reads: the changed test files, the helpers left unfrozen and the dependency reader. */
export type AcceptedOnlyHelpersParams = {
	root: string
	/** The code helpers that differ from their last freeze, in the caller's order. */
	unfrozen: readonly string[]
	/** Every changed test file with the kinds of its cases. */
	files: readonly ChangedTestFile[]
	/** The test code a test file depends on. */
	dependenciesOf: (file: string) => readonly string[]
}

/** What `acceptedOnlyHelperLinesOf` reads: the case lines (with their notes) and the unfrozen helpers. */
export type AcceptedOnlyHelperLinesParams = {
	cases: readonly CaseStatusLine[]
	unfrozen: readonly string[]
}
