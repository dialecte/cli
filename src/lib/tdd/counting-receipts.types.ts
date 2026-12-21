import type { RetiredRed } from './retired-reds.types.ts'
import type { LotCaseEntry, TddLedger, TestCaseId } from './tdd.types.ts'

/** What `countingReceipts` reads: the ledger, the case, and the lot's declarations and retirements now. */
export type CountingReceiptsParams = {
	ledger: TddLedger
	testCase: TestCaseId
	/** The lot file's `accept` entries now. */
	acceptances: readonly LotCaseEntry[]
	/** The lot file's `revised` entries now. */
	revisions: readonly LotCaseEntry[]
	/** The lot store's retirements of reds, read once per command (see `retiredCutOf`). */
	retired: readonly RetiredRed[]
}
