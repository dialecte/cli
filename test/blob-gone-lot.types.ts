/** What a blob-gone lot holds: its repository, its worktree (a real one, or the path of a gone one), its base. */
export type BlobGoneLot = {
	repository: string
	worktree: string
	lotFolder: string
	name: string
	/** The full commit the lot's identity records as its base, and its worktree's fork point. */
	base: string
}
