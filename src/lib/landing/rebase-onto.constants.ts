/** The folders git keeps under its git folder while a rebase is in progress (the merge backend, then the apply one). */
export const REBASE_STATE_PATHS = ['rebase-merge', 'rebase-apply'] as const

/** Why a rebase reads not undone when `git rebase --abort` exited 0 and git still holds a rebase in progress. */
export const REBASE_STATE_LEFT = 'a rebase is still in progress after git rebase --abort'
