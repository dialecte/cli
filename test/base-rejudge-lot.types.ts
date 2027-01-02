/** The shapes of a base-rejudge lot's scenario. */

/** The verdict on the lot base the ledger holds for a case. */
export type RecordedVerdict = { case: string; reason: string }

export type RejudgeScenario = {
	/** `src/add.ts` of the first base. */
	add?: string
	/** The files the lot's branch commits. */
	branch: Record<string, string>
	/** What the commit on `main` writes before the lot is rebased on it. */
	moved: Record<string, string>
	/** The marked refusals of the ledger. */
	verdicts?: RecordedVerdict[]
	/** The accept lines of the store, oldest first; each case also gets its `accept` entry in the lot file. */
	accepts?: {
		case: string
		evidence: 'base' | 'person' | `round-${number}`
		/** The line is written at an older case hash than the case has now. */
		atOlderHash?: true
	}[]
	/** The cases of the lot file's `accept` entries. Default: those of `accepts`. */
	declared?: string[]
	/** A case given a red after its verdict, that red then retired. */
	retiredRed?: string
	/** When the person retired it. Default: the red's own time. */
	retiredAt?: string
}
