import type { AcceptStoreLine } from './accept-evidence.types.ts'
import type { LotCaseEntry, ProductionState, TddReceipt, TestCaseId } from './tdd.types.ts'

export type BaseVerdictClass = 'passes' | 'fails' | 'cannot judge'

/** The writer that made a case's verdict on the lot base: its map reads the new one. */
export type BaseVerdictShape = 'ran green' | 'revised'

/** A case whose proof may rest on the lot base: its verdict there, at its text now. */
export type BaseEvidenceCase = {
	testCase: TestCaseId
	caseHash: string
	shape: BaseVerdictShape
	was: BaseVerdictClass
}

export type RejudgedCase = {
	case: string
	shape: BaseVerdictShape
	was: BaseVerdictClass
	now: BaseVerdictClass | 'not judged'
	planned: boolean
}

export type RejudgePlan = { entries: TddReceipt[]; production: ProductionState }

export type BaseRejudge =
	| { refused: string }
	| { base: string; cases: RejudgedCase[]; holds: boolean; planned?: RejudgePlan }

/** What the holds answer of a re-judge reads in the lot's worktree. */
export type HoldsInputs = {
	/** The lot file's `accept` entries. */
	declared: LotCaseEntry[]
	/** The lines of the lot store's `accepts.jsonl` of the package. */
	storeLines: AcceptStoreLine[]
}
