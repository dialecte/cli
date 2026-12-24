import type { RetiredRed } from './retired-reds.types.ts'
import type { LotCaseEntry, LotMovedEntry, TddLedger, TestCaseId } from './tdd.types.ts'

/**
 * Whether a `moved` entry is in use, the one answer the gate's note, green's books and `lot status` share:
 * the source's red is carried to the target (`carries`), retired because the target earned its own red
 * (`superseded`), owed because nothing carries it (`in-use`), or the source holds no red (`unused`).
 */
export type MovedEntryUse = 'carries' | 'superseded' | 'in-use' | 'unused'

/** A case of the change as the entry's target is read from: its identity, its hash now, and whether its file moved with its bytes. */
export type MovedUseCase = TestCaseId & {
	caseHash?: string
	movedFile?: boolean
}

/** What `movedEntryUseOf` reads: the entry, the ledger, the listed cases and files, and the lot's declarations. */
export type MovedEntryUseParams = {
	entry: LotMovedEntry
	ledger: TddLedger
	/** The cases of the change's listed files, each at its hash now. */
	cases: readonly MovedUseCase[]
	/** The listed test files; a `movedFile` one is a target carried with its bytes. */
	files: readonly { file: string; movedFile?: boolean }[]
	/** The declarations the read rule counts receipts through (see `countingReceipts`). */
	acceptances: readonly LotCaseEntry[]
	revisions: readonly LotCaseEntry[]
	retired: readonly RetiredRed[]
}

/** An entry with its use: what the state carries for the gate and `lot status`. */
export type MovedEntryUseLine = { entry: LotMovedEntry; use: MovedEntryUse }

/** What one `moved` entry is read as over a run: its use, and the source cases it retires or leaves owed. */
export type MovedEntryRead = MovedEntryUseLine & {
	/** The labels of the source cases a `carries` or `superseded` entry retires; none otherwise. */
	retiredLabels: string[]
	/** The labels of the source cases of an `in-use` entry, whose red is owed; none otherwise. */
	owedLabels: string[]
}
