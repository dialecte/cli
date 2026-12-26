import type { LotSymbolEvidence } from '../src/lib/tdd/lot-symbol-evidence.types.ts'

/** What one case did on the base, as a row states it; a matcher stands where a row pins less than the whole text. */
export type ReachOutcome = {
	kind: 'red' | 'refused' | 'passes'
	reason?: unknown
	cannotJudge?: true
	evidence?: LotSymbolEvidence
}

/** One whole fixture of the base run: the lot's test file and other files, and what each case does there. */
export type ReachRow = {
	/** The test file, a whole document. */
	test: string
	/** The other files the lot's tree holds, over the shared lot files. */
	written?: Record<string, string>
	/** The test-code files the test file depends on. */
	dependencies?: string[]
	/** By case name, in the order the cases are asked for. */
	cases: Record<string, ReachOutcome>
}
