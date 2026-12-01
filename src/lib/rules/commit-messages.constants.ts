/** The commit reader of a lot (`commitFaults`, `readLotCommits`): how git gives the commits, and the lines naming a fault. */

/** `git log` of a lot's commits: sha, author name and mail, committer name and mail, message, each NUL-ended (`-z`). */
export const LOT_COMMITS_FORMAT = '--format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%B'

/** The fields of one commit in `LOT_COMMITS_FORMAT`'s output. */
export const LOT_COMMIT_FIELD_COUNT = 6

/** A trailer line, as git reads one: a token of letters, digits and `-`, a colon, its value. */
export const TRAILER_LINE_PATTERN = /^([A-Za-z0-9][A-Za-z0-9-]*)[ \t]*:[ \t]*(.*)$/

/** A line continuing the trailer above it: it starts with a space or a tab. */
export const TRAILER_CONTINUATION_PATTERN = /^[ \t]+\S/

/**
 * The prefixes git itself writes in a trailer block: a block of other lines is still one when a quarter of its lines
 * are trailers and one of them starts so (`git interpret-trailers`).
 */
export const GIT_GENERATED_TRAILER_PREFIXES: readonly string[] = [
	'Signed-off-by: ',
	'(cherry picked from commit ',
]

/** The share of trailer lines a block holding a git-generated line needs to be a trailer block. */
export const TRAILER_SHARE_WITH_GIT_LINE = 0.25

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
