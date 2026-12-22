/**
 * The message of the merge commit land writes into a lot: `{role}` is one of `MERGE_ROLES`, never a branch name, and
 * the message carries no sha and no log, so a config cannot add text to it.
 */
export const MERGE_MESSAGE = 'Merge {role} into the lot'

/** The fixed words that name what a land merges into a lot, keyed by the move that merges it. */
export const MERGE_ROLES = {
	ontoOrigin: "origin's base",
	onParentTip: 'the parent tip',
	followHost: "the host's rewrite",
} as const

/** The ref git keeps while a merge is stopped: its presence, never git's text, says the worktree is mid-merge. */
export const MERGE_HEAD_REF = 'MERGE_HEAD'

/** The reason a merge counts as not undone when `git merge --abort` exits 0 yet `MERGE_HEAD` stays. */
export const MERGE_HEAD_LEFT = `${MERGE_HEAD_REF} is still there after git merge --abort`
