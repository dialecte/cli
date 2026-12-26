/** Why a removal would lose a commit: dropped from its branch (a branch reflog held it), or detached (a HEAD reflog only). */
export const LOST_WHYS = ['dropped', 'detached'] as const

/** Each `LOST_WHYS` value by name. */
export const LOST_WHY = { dropped: 'dropped', detached: 'detached' } as const satisfies Record<
	(typeof LOST_WHYS)[number],
	(typeof LOST_WHYS)[number]
>

/** Why a branch whose work all landed is still in use. */
export const NO_OWN_COMMIT_REASONS = {
	emptyReflog: 'nothing in its reflog',
	onlyCreation: 'no commit of its own in its reflog',
	sinceWorktree: 'no commit of its own since the worktree was made',
} as const

/**
 * The lines of the keep rules: `{count}` and the short `{commits}`. `lost`: what a removal would lose; `since`: a
 * merged lot's work beyond its landed tip; `droppedHeld`: commits a worktree removal leaves held by its branch's reflog
 * alone, said as information. `unread`: a read that failed (`{what}`, the `{read}` in the cli's words) or a reflog file
 * that cannot be read; `reflogUnlisted`: entries of a reflog file git did not list.
 */
export const LOST_WORK_TEXTS = {
	lost: '{count} commit(s) its removal would lose: {commits}',
	since: '{count} commit(s) made since its landing: {commits}',
	droppedHeld:
		"{commits}: dropped from the branch, kept in its reflog until git's reflog expiry (gc.reflogExpireUnreachable)",
	unread: 'could not read {what}: {read}',
	missing: '{file} is missing',
	notFile: '{file} is not a file',
	reflogUnlisted:
		'could not read the reflog of {ref}: {count} entr(ies) git did not list in {file}',
} as const

/** What each read of a removal's records and holders is, as its unread line says it (`{what}`). */
export const LOST_WORK_SUBJECTS = {
	tip: 'the tip of {ref}',
	reflog: 'the reflog of {ref}',
	head: 'the HEAD of {worktree}',
	headReflog: 'the HEAD reflog of {worktree}',
	ownRefs: 'the own refs of {worktree}',
	holderRefs: 'the holder refs',
	holderReflogs: 'the holder reflogs',
	unreached: 'the commits no holder reaches',
	holderReached: 'the commits the holders reach',
	landed: 'the landed change of {commit}',
} as const

/** The ref namespaces a removal's holders are read from. */
export const BRANCH_REF_PREFIX = 'refs/heads/'
export const TAG_REF_PREFIX = 'refs/tags/'
export const REMOTE_REF_PREFIX = 'refs/remotes/'

/** The folder of the repository's git folder holding each linked worktree's own (`worktrees/<id>/`). */
export const WORKTREES_ADMIN_FOLDER = 'worktrees'

/** The header `diff-tree --stdin` writes before each commit's patch: a NUL, then its id. */
export const CHANGE_HEADER_FORMAT = '%x00%H'

/** A patch line naming the blobs of a change (`index <old>..<new> <mode>`): left out of its change id. */
export const DIFF_INDEX_LINE_PREFIX = 'index '

/** The line numbers of each hunk header of a patch (`@@ -1,2 +3,4 @@`), what follows them left out. */
export const HUNK_RANGES_PATTERN = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/gm

/** Where each file's section of a patch opens. */
export const FILE_SECTION_PATTERN = /^(?=diff --git )/m

/** A section git prints no lines for (a binary file, a `-diff` path): only its index line tells two changes apart. */
export const BINARY_SECTION_PATTERN = /^Binary files /m

/** How `rev-list --cherry-mark` opens a commit whose patch the other side holds too. */
export const PATCH_EQUIVALENT_MARK = '='

/** The refs a linked worktree holds of its own, read from it: they go with it. */
export const PER_WORKTREE_REF_PREFIXES = ['refs/worktree/', 'refs/bisect/'] as const

/** One reflog line, `<old id> <new id> ...`: 40-character ids, or 64 in a sha256 repository. */
export const REFLOG_LINE_PATTERN =
	/^(?:[0-9a-f]{40}|[0-9a-f]{64}) (?<next>[0-9a-f]{40}|[0-9a-f]{64}) /

/** The id that names no commit: a reflog entry to it (a rename in a HEAD reflog) lists nothing. */
export const NULL_ID_PATTERN = /^0+$/
