import type { LotTokenTotal } from '../events/token-totals.types.ts'

/** What one driving session may drive before it renews: distinct steps, distinct review rounds. */
export type SessionBudget = { steps: number; rounds: number }

/** The renewal recorded in the session: when, why, what was due, and whether it was forced or left a partial worktree. */
export type SessionRenew = {
	at: string
	reason: string
	due: 'steps' | 'rounds' | null
	forced: boolean
	partial: boolean
}

/** The session that drives a lot across steps, read from the lot's events after the last session start. */
export type LotSession = {
	/** The last `lot.session-started`; null: none recorded, the session is the whole lot. */
	started: { at: string; hosts: string[] } | null
	steps: number
	rounds: number
	/** Ended station runs of the session (any station): data for tuning, never a threshold. */
	stations: number
	tokens: LotTokenTotal
	budget: SessionBudget
	due: 'steps' | 'rounds' | null
	renew: SessionRenew | null
	/** The running start (`runningStart` of the walk's timeline), whatever the walk answers; null when none. */
	running: { run: string; station: string; at: string } | null
}
