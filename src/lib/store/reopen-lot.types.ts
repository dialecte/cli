/** What a reopened lot records of the landing it supersedes. */

/** The landing a `reopen` transition supersedes (copied from `landing.json`) and the round that reviews the reopen. */
export type ReopenedLanding = {
	number: number
	url: string
	head: string
	landedAt: string
	/** The reopen round: the highest snapshot round at the reopen, plus one. */
	round: number
}

/** What `lotState` and `lot status --json` report of a reopened lot. */
export type ReopenedReport = {
	/** The time of the reopen transition. */
	at: string
	reason: string
	number: number
	head: string
	round: number
}
