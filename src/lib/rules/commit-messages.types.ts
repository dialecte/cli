/** A name and mail address, as git records the author or the committer of a commit. */
export type CommitIdentity = {
	name: string
	mail: string
}

/** A commit of a lot, as `git log -z --format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%(trailers...)%x00%B` gives it. */
export type LotCommit = {
	sha: string
	author: CommitIdentity
	committer: CommitIdentity
	/** The whole message, its subject on line 1. */
	message: string
	/** The trailers git reads in the message (its last trailer block, folded values unfolded). */
	trailers: CommitTrailer[]
}

/** A commit naming a coding-agent host or holding a forbidden word: where, and the value that names it. */
export type CommitFault = {
	sha: string
	/** `trailer <key>`, `author`, `committer` or `message line <n>` (1-based); a private word in a trailer key masked. */
	field: string
	/** The trailer's value, the identity as `<name> <<mail>>`, or the text a pattern matched on the line; a word of a private list masked. */
	value: string
}

/** A trailer of a commit message's trailer block: its key as written, its value (continuation lines joined). */
export type CommitTrailer = {
	key: string
	value: string
}

/**
 * The commits a reader takes: `base` for the lot's own (`base..HEAD`), or `range`, one revision range passed to
 * `git log` as is (`HEAD^!` for a merge commit alone, `<onto>..HEAD` for the commits a rebase replayed).
 */
export type LotCommitsRange = { base: string } | { range: string }
