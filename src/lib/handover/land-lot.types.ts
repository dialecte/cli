/** What `lot land` answers: its exit code and the lines it prints, in order. */
export type LandingResult = { exitCode: number; lines: string[] }

/** The landing record (`landing.json` in the lot's store folder). */
export type LandingRecord = {
	schema: number
	number: number
	url: string
	branch: string
	/** The tip pushed for the change request. */
	head: string
	at: string
}

/**
 * What the move onto origin's base did: nothing, or a line and the revision range of the commits it wrote (the merge
 * commit alone, or the commits a rebase replayed), which the commit holds read again; or its refusal and exit.
 */
export type OriginMove = { line?: string; wrote?: string } | { refusal: string; exitCode: number }
