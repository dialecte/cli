/** A rebase of the lot checked out in `worktree`: the commits of `upstream..HEAD` replayed onto `onto`. */
export type RebaseOntoParams = {
	/** The lot's worktree, its branch checked out. */
	worktree: string
	/** The commit the replayed commits land on. */
	onto: string
	/** The commit the replayed commits start after (`onto` itself for a plain `git rebase <onto>`). */
	upstream: string
}

/**
 * How a rebase of a lot ended: `done` with the revision range of the commits it replayed; `conflict` with the unmerged
 * files, the rebase that stopped undone; `notUndone` when the rebase stopped and could not be undone (the worktree is
 * mid-rebase), with git's reason; `failed` when git refused the rebase before it started (a hook), with its reason.
 */
export type RebaseOntoAnswer =
	| { kind: 'done'; wrote: string }
	| { kind: 'conflict'; files: string[] }
	| { kind: 'notUndone'; files: string[]; reason: string }
	| { kind: 'failed'; reason: string }
