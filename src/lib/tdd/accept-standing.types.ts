import type { DeclaredCaseEntry, TddReceipt, TestCaseId } from './tdd.types.ts'

/** Where an accept entry of a case stands for a reader: see `acceptStandingOf`. */
export type AcceptStanding =
	| 'none'
	| 'counts'
	| 'receipt-not-written'
	| 'other-version'
	| 'unbacked'
	| 'retired'

export type AcceptStandingParams = {
	testCase: TestCaseId
	/** The case hash the reader knows the case at now. */
	caseHash: string
	/** The lot file's `accept` entries, each read against the lot store. */
	declared: readonly DeclaredCaseEntry[]
	/** The receipts of the case that count (`countingReceipts`). */
	counting: readonly TddReceipt[]
	/** The case's own red then green proves it: its accept entry is not judged. */
	proven: boolean
}

export type AcceptStandingNoteParams = {
	standing: AcceptStanding
	testCase: TestCaseId
	/** The run's lot; `UNNAMED_LOT` stands in when unknown. */
	lot: string | undefined
}
