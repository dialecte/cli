/** The fingerprints of what a lot changes, as a review records them. */
export type OwnChange = {
	/** The lot's own change: sha256 over every file that differs between the lot base and the tree. */
	change: string
	/** The same over the test code alone. */
	tests: string
}

/** One file of a lot's change: its path, and its mode and content id before and after. */
export type ChangedFile = { path: string; sides: string }
