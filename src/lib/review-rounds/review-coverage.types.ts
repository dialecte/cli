/** Who gave a reading, as a line names it. */
export type ReadingAuthor = string

/** One review that ended, or one signed verify: what it read, and its word now. */
export type Reading = {
	content: string | undefined
	/** `answered`: it asked for fixes and a fixer ended after it. */
	word: 'approve' | 'asks-fixes' | 'answered'
	by: ReadingAuthor
}

/** What the readings say of one content. */
export type ReviewCoverage =
	| { kind: 'covered'; by: ReadingAuthor }
	| { kind: 'asks-fixes'; by: ReadingAuthor }
	| { kind: 'uncovered'; last: ReadingAuthor | undefined }
