import type { LotMovedEntry, TddLedger, TestCaseId } from './tdd.types.ts'

/** What `movedSourcesOf` reads: the entries, the case whose sources are wanted, the cases the ledger knows. */
export type MovedSourcesParams = {
	entries: readonly LotMovedEntry[]
	target: TestCaseId
	/** The cases the ledger knows (`ledgerCasesOf`), to read each written `from`. */
	known: readonly TestCaseId[]
}

/** What `finalTargetsOf` reads: the entries, the entry whose targets are wanted, the cases of the change now. */
export type FinalTargetsParams = {
	entries: readonly LotMovedEntry[]
	entry: LotMovedEntry
	/** The cases the ledger knows (`ledgerCasesOf`), to read each written `from` and `to`. */
	known: readonly TestCaseId[]
	/** The cases of the change now: an entry's `to` outside it passes the walk on. */
	inChange: readonly TestCaseId[]
	/** The project the walk starts in; the entry's own `from` gives it when left out. */
	project?: string
}

/** One hop of a forward walk: the entry followed and the concrete case it reaches. */
export type ForwardHop = {
	entry: LotMovedEntry
	to: TestCaseId
}

/** What the forward hops out of a case are read from. */
export type ForwardHopsParams = {
	entries: readonly LotMovedEntry[]
	current: TestCaseId
	known: readonly TestCaseId[]
}

/** What the forward walk reads: the hops it starts on, the entries, the known cases, the cases of the change. */
export type ForwardWalkParams = {
	entries: readonly LotMovedEntry[]
	first: readonly ForwardHop[]
	known: readonly TestCaseId[]
	inChange: readonly TestCaseId[]
}

/** What `movedChainOf` reads: the entries, the concrete case the walk starts from, the known cases, the cases of the change. */
export type MovedChainParams = {
	entries: readonly LotMovedEntry[]
	/** A concrete case: its project is `'unit'` or `''`, never "unknown". */
	from: TestCaseId
	/** The one `known` list (`chainKnownOf`). */
	known: readonly TestCaseId[]
	/** The cases of the change now: a `to` the change holds stops the forward walk. */
	inChange: readonly TestCaseId[]
}

/** The cases a chain reaches from a case: its sources (nearest first, `from` excluded) and its final targets. */
export type MovedChain = {
	sources: TestCaseId[]
	targets: TestCaseId[]
}

/** What `chainStartsOf` reads: the entries, a written `from`, the known cases. */
export type ChainStartsParams = {
	entries: readonly LotMovedEntry[]
	written: string
	known: readonly TestCaseId[]
}

/** What `chainKnownOf` reads: the ledger and the cases of the run or the change. */
export type ChainKnownParams = {
	ledger: TddLedger
	cases: readonly TestCaseId[]
}

/** What `chainReadingOf` reads: a written case id and the known cases. */
export type ChainReadingParams = {
	written: string
	known: readonly TestCaseId[]
}

/** What `sameChainCase` compares: two concrete readings. */
export type SameChainCaseParams = {
	left: TestCaseId
	right: TestCaseId
}
