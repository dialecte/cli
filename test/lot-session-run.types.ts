/** How a due lot's worktree stands against the state its last station end handed over. */
export type DueShape =
	/** an uncommitted file, and the last end carries the hash of that very state */
	| 'at-hash'
	/** the same, then the file is rewritten after the last end */
	| 'changed'
	/** a clean worktree and no hash recorded */
	| 'clean'
	/** the worktree of the identity does not exist */
	| 'gone'

/** What `dueLot` builds: two implementer ends at steps 1 and 2 (two steps, due), then what is asked. */
export type DueLotParams = {
	shape?: DueShape
	simulated?: boolean
	/** A station run left open after the two ends. */
	open?: 'implementer' | 'reviewer'
	/** A question is open on the lot. */
	asked?: boolean
}

/** The fields of an event of a session kind that a row compares. */
export type OwnFields = Record<string, unknown>
