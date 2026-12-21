import type { TimelineEntry } from '../store/next-station.types.ts'

/** What the last station or check handed over, against the worktree as it is now. */
export type HandedOverRead = {
	/** True when the worktree's state hash differs from the recorded one (no record: any changed path). */
	partial: boolean
	/** The worktree's state hash now. */
	current: string
	/** The state hash the latest entry carrying one recorded; null when none carries one. */
	recorded: string | null
	/** The entry that handed it over; null when none carries a hash. */
	last: { kind: 'station.end' | 'check'; at: string; station?: string } | null
	/** The paths `git status` lists in the worktree, less those the state hash leaves out. */
	uncommitted: number
}

/** The state of the worktree could not be read: git failed or the worktree is missing. */
export type HandedOverUnreadable = { unreadable: string }

export type HandedOver = HandedOverRead | HandedOverUnreadable

/** What `handedOverOf` reads: the walk's timeline and the lot's worktree root. */
export type HandedOverParams = {
	timeline: readonly TimelineEntry[]
	worktree: string
}

/** An entry of the timeline that carries the hash of the state it handed over. */
export type HashedEntry = Extract<TimelineEntry, { kind: 'station.end' | 'check' }> & {
	stateHash: string
}
