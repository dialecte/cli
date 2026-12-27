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

/** Who reads the note: the case-hash readers (status, red, green, the gate) or the commit hook (file bytes). */
export type AcceptReader = 'case-hash' | 'hook'

export type AcceptStandingNoteParams = {
	standing: AcceptStanding
	/** The reader's view; the case-hash readers when left out. */
	reader?: AcceptReader
	testCase: TestCaseId
	/** The run's lot; `UNNAMED_LOT` stands in when unknown. */
	lot: string | undefined
}
