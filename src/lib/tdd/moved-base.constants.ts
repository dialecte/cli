/** The lines of a lot judged against a base that moves or has moved. */
export const MOVED_BASE_LINES = {
	midOperation:
		'tdd {subcommand}: a merge or a rebase is in progress in this worktree: the lot base is read from the commit before it, so every file it brings in would read as an edit of this lot; finish it and commit it, then run tdd {subcommand} again',
	midSquash:
		"tdd {subcommand}: a squash merge is in progress in this worktree: once committed, every file it brings in stays an edit of this lot; a person can undo it with git reset --merge, which also drops anything staged since (commit or set aside the lot's own edits first; restoring the files leaves the squash in progress, and a squash message left behind triggers this line too), then merge the base without --squash and run tdd {subcommand} again; an automated session does not run the reset: it stops and reports this line",
} as const
