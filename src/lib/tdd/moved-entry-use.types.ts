import type { RetiredRed } from './retired-reds.types.ts'
import type {
	DeclaredCaseEntry,
	LotCaseEntry,
	LotMovedEntry,
	TddLedger,
	TddReceipt,
	TestCaseId,
} from './tdd.types.ts'

/**
 * Whether a `moved` entry is in use, the one answer the gate's note, green's books and `lot status` share:
 * the source's red goes to the target (`carries`), the source's accept is carried to it (`carries-accept`),
 * retired through the target's own red or revision (`superseded`), owed because no target takes it (`in-use`), or the
 * source holds no red (`unused`).
 */
export type MovedEntryUse = 'carries' | 'carries-accept' | 'superseded' | 'in-use' | 'unused'

/** A case of the change as the entry's target is read from: its identity, its hash now, and whether its file moved with its bytes. */
export type MovedUseCase = TestCaseId & {
	caseHash?: string
	/** The test call the case hash covers besides the name: a source's red is compared at this body under the source's own name. */
	body?: string
	movedFile?: boolean
}

/** What `movedEntryUseOf` reads: the entry, the ledger, the listed cases and files, and the lot's declarations. */
export type MovedEntryUseParams = {
	entry: LotMovedEntry
	/** Every `moved` entry of the lot, to chain the entry through (the entry alone when absent). */
	entries?: readonly LotMovedEntry[]
	ledger: TddLedger
	/** The cases of the change's listed files, each at its hash now. */
	cases: readonly MovedUseCase[]
	/** The listed test files; a `movedFile` one is a target carried with its bytes. */
	files: readonly { file: string; movedFile?: boolean }[]
	/** The declarations the read rule counts receipts through (see `countingReceipts`). */
	acceptances: readonly DeclaredCaseEntry[]
	revisions: readonly LotCaseEntry[]
	retired: readonly RetiredRed[]
}

/** What `movedEntryReadsOf` reads: the entries to read, and which cases the run judges (ran, not skipped, targeted). */
export type MovedEntryReadsParams = Omit<MovedEntryUseParams, 'entry'> & {
	moves: readonly LotMovedEntry[]
	/** The one `known` list of the call chain (`chainKnownOf`); built from the ledger and `cases` when left out. */
	known?: readonly TestCaseId[]
	/** Whether the run gives the case a verdict: a source retires through a revised target only when it does. */
	judged: (params: { testCase: TestCaseId }) => boolean
}

/** An entry with its use: what the state carries for the gate and `lot status`. */
export type MovedEntryUseLine = { entry: LotMovedEntry; use: MovedEntryUse }

/** What one `moved` entry is read as over a run: its use, and the source cases it retires or leaves owed. */
export type MovedEntryRead = MovedEntryUseLine & {
	/**
	 * The labels of the entry's own source cases one of its targets takes the red of (`isRedPassedTo`); none for an
	 * `unused` or `carries-accept` entry.
	 */
	retiredLabels: string[]
	/** The labels of the other source cases of the entry; none for an `unused` or `carries-accept` one. */
	owedLabels: string[]
}

/** What `isRedPassedTo` reads of one source and one target of a `moved` entry. */
export type IsRedPassedToParams = {
	target: MovedUseCase
	/** The target's receipts that count (`countingReceipts`): the only ledger facts of the target read. */
	counting: readonly TddReceipt[]
	/** The source, as a receipt's `movedFrom` names it. */
	source: TestCaseId
	/** The source's latest counting red. */
	sourceRed: TddReceipt | undefined
	/** The run gives the target a verdict. */
	judged: boolean
	/** The target's file came with its bytes. */
	movedFile: boolean
	/** The target holds the call of the source's latest red, under the source's name or its own. */
	sameCall: boolean
	/** A counting, case-form `revised` entry names the target. */
	revised: boolean
}

/** What `askedTargetsOf` reads: the same reads as the entries' readings. */
export type AskedTargetsOfParams = MovedEntryReadsParams

/** What one entry is read with: its own reads, the `known` cases and the chain. */
export type EntryReading = MovedEntryUseParams & {
	known: readonly TestCaseId[]
	/** Every `moved` entry of the lot, the chain the entry is read through. */
	entries: readonly LotMovedEntry[]
}

/** One entry read over a run: which cases it judges. */
export type RunReading = EntryReading & Pick<MovedEntryReadsParams, 'judged'>

/** One source of an entry and one target it can pass its red to, with the facts `isRedPassedTo` reads. */
export type RedPair = {
	source: TestCaseId
	/** The source holds a counting red. */
	hasRed: boolean
	facts: IsRedPassedToParams
}
