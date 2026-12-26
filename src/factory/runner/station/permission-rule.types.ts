/** What a cell of the permission matrix says: an answer, or a answer that holds only inside some roots. */
export type PermissionCell =
	| 'allow'
	| 'reject'
	| 'ask'
	| 'allow-inside-worktree-or-lot'
	| 'allow-inside-worktree'
