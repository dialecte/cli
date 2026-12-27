import type { CHANGE_UNKNOWN } from './accept-chain.constants.ts'
import type { AcceptCurrents } from './accept-evidence.types.ts'
import type { LotMovedEntry, TddLedger, TestCaseId } from './tdd.types.ts'

/**
 * What `readAcceptances` reads: the lot file's package root, the lot store folder the run reaches, the cases at what
 * they are now, and, to carry the accept of a moved case, the lot's `moved` entries, the test call of a case, and the
 * cases of the change now.
 */
export type ReadAcceptancesParams = {
	root: string
	/** The lot folder the run reaches (`ownLotFolderOf`); undefined when none. */
	lotFolder: string | undefined
	current: AcceptCurrents
	/** The worktree's ledger, when the caller read it already. */
	ledger?: TddLedger
	/** The one `known` list of the call chain (`chainKnownOf`); built from the ledger and `current` when left out. */
	known?: readonly TestCaseId[]
	/** Every `moved` entry of the lot: the chain an accept travels along. */
	moves: readonly LotMovedEntry[]
	/** The test call of a case now (`RunCase.body`): a carried accept is checked at the source's name over this body. */
	bodyOf: (testCase: TestCaseId) => string | undefined
	/**
	 * The cases of the change now: an accept travels only from a case absent from it (a move, never a copy). `CHANGE_UNKNOWN`
	 * when the caller has no listing: nothing travels.
	 */
	inChange: readonly TestCaseId[] | typeof CHANGE_UNKNOWN
}
