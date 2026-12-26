import type { RunCase, TddReceipt, TestCaseId } from './tdd.types.ts'

/** What a source of a moved case is given: its red is carried, it is skipped (nothing carried, nothing refused), or it is refused. */
export type SourceVerdict = 'carry' | 'skip' | 'refuse'

/** What `sourceVerdictOf` reads: the facts the table of one source is decided on. */
export type SourceVerdictParams = {
	/** The source holds a counting red. */
	red: boolean
	/** The target holds the call the source's red froze. */
	sameCall: boolean
	/** The dependency and own-code checks keep the red (`differing` empty and `ownCode.kind === 'kept'`). */
	kept: boolean
	/** The entry's `to` is a case (`isCaseForm`), not a file or a glob. */
	caseEntry: boolean
	/** The target is declared revised (counted), file and glob entries included. */
	targetRevised: boolean
	/** The target holds a verified accept entry of its own (not a carried one). */
	targetAccepted: boolean
}

/** What `holdsCallOf` compares: an earlier case with its red, and the case of the run that may hold its call. */
export type HoldsCallParams = {
	from: TestCaseId
	red: Pick<TddReceipt, 'caseHash'>
	target: Pick<RunCase, 'name' | 'body'>
}
