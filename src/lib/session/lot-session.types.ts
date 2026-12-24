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
