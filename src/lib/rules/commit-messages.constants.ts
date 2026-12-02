/** The commit reader of a lot (`commitFaults`, `readLotCommits`): how git gives the commits, and the lines naming a fault. */

/**
 * `git log` of a lot's commits: sha, author name and mail, committer name and mail, git's own reading of the trailers
 * (`\x1f` between trailers, `\x1e` between a key and its value), message, each NUL-ended (`-z`).
 */
export const LOT_COMMITS_FORMAT =
	'--format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%(trailers:only,unfold,separator=%x1f,key_value_separator=%x1e)%x00%B'

/** The fields of one commit in `LOT_COMMITS_FORMAT`'s output. */
export const LOT_COMMIT_FIELD_COUNT = 7

/** Trailer separator of a trailer field: between two trailers. */
export const TRAILER_FIELD_SEPARATOR = '\x1f'

/** Trailer separator of a trailer field: between a key and its value. */
export const TRAILER_KEY_VALUE_SEPARATOR = '\x1e'

/**
 * Git's default trailer rules and output, whatever the repository's config, put before `log`: no replace ref stands
 * another commit in for a lot commit, `:` is the one trailer separator, `#` the comment character (a letter would drop
 * a trailer line as a comment) and the output is UTF-8.
 */
export const GIT_TRAILER_PINS: readonly string[] = [
	'--no-replace-objects',
	'-c',
	'trailer.separators=:',
	'-c',
	'core.commentChar=#',
	'-c',
	'i18n.logOutputEncoding=UTF-8',
]

/** The fields of a fault, `{key}` and `{line}` filled. */
export const COMMIT_FAULT_FIELDS = {
	trailer: 'trailer {key}',
	author: 'author',
	committer: 'committer',
	message: 'message line {line}',
} as const

/** The message of a `commit-identity` finding of `dialecte rules`. */
export const COMMIT_IDENTITY_MESSAGE =
	'{field} names a coding-agent host or a forbidden word: {value}; reword the commit'

/** `lot land`'s refusal of a lot commit naming a coding-agent host or holding a forbidden word: nothing pushed. */
export const COMMIT_FAULT_LANDING_LINE =
	"lot land: commit {sha} {field} names a coding-agent host or a forbidden word: {value}; reword it (git commit --amend for the last commit, --reset-author for its author; an older commit through a rebase of the lot's commits) and land again"
