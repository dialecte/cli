/** A watch on the silence of a prompt in flight. */
export type StallWatch = {
	/** The silence that cancelled the turn, once it did. */
	stalled(): { silentMs: number } | undefined
	/** Ends the watch: no timer is left, no event read. */
	stop(): void
}

/** The stop of the agent that follows a cancel, unless the turn ended first. */
export type CloseFollowUp = { arm(): void; clear(): void }
