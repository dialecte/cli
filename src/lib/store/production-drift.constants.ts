/** What `tdd red` says of production changed after the last edit station ended. */
export const PRODUCTION_DRIFT_LINES = {
	head: '{verb}: refused: production changed after the last edit station ended ({station}, run {run}, {at}) and no edit station is open (paths from the repository top; a committed change counts too):',
	file: '  production: {file}',
	deleted: '  production: {file} (deleted)',
	route:
		'undo each change in the worktree (no commit is needed), then run {verb} again: git show {tree}:<file> prints what the station handed over, a deleted file is written back from it, a file it did not hold moves out of the worktree; the file mode counts (git ls-tree {tree} <file> shows it)',
	why: 'to make a case fail, edit its test in a test-writer station, never production; a change of production that is meant, one a commit hook made too, is undone first, then made again in the next implementer or fixer station',
	unchecked:
		'! {verb}: not checked: whether production changed after the last edit station ended: {mark}; each red of this run records it; the end of the next edit station that changes a file closes it, and a red taken after that end is checked',
	mark: '{reason} (lot base at that end: {before}, now: {now})',
} as const

/** Why the comparison was not made: `{reason}` of the mark. */
export const DRIFT_UNCHECKED_REASONS = {
	otherBase: 'the lot base changed since the end of run {run}',
	baseMoved: 'the lot base changed during run {run}, or its start or its end recorded none',
	noBase: 'the end of run {run} recorded no lot base',
	baseUnread: 'the lot base cannot be read now',
	readFailed: 'a read failed: {problem}',
} as const

/** What the mark writes for a lot base it does not hold. */
export const DRIFT_BASE_LINES = {
	notRecorded: 'not recorded',
	notRead: 'not read',
} as const

/** How many characters of a commit the mark writes. */
export const DRIFT_COMMIT_LENGTH = 12
