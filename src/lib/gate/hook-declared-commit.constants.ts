import type { MessageSource, RefusedReason } from './hook-declared-commit.types.ts'

/** The hook's commit-set step (`hook-commit-set.ts`), as its line names it. */
export const COMMIT_SET_STEP = { name: 'commit-set', run: '' } as const

/**
 * The texts of the hook's commit-set step: `{state}` a lot's state, `{index}` an entry's place in the list, `{of}`
 * its length, `{message}` an entry's message, `{paths}` paths, `{entry}` the entry a path belongs to.
 */
export const COMMIT_SET_TEXTS = {
	whole: 'whole commit',
	declared: 'entry {index} of {of}: {message}',
	throwaway: "a review throwaway: its round's fixes are held when they reach the lot's branch",
	terminal: 'a {state} lot: terminal, nothing lands from it',
	simulated: 'a simulated lot: it holds no commit list',
	firstCommit: 'a first commit: no lot base to judge the commit set against',
	merge: "a merge commit: the base's own paths are not the lot's; the next commit is judged",
	handover: 'a hand-over commit: the reviewed folder holds its own commit list',
	split: 'entry {entry} of the commit list is cut in two: {paths} left out',
	reverted:
		'entry {entry} of the commit list: {paths} staged, then changed back to the lot base on disk',
	order: 'entry {entry} of the commit list is left out while a later entry is committed: {paths}',
	empty:
		'the commit holds no entry of the commit list: entry {entry} is the first to commit, {paths} left out',
	noBase:
		'no base branch: a partial commit cannot be judged ({paths} left out, the first in entry {entry})',
	overlap:
		'{path} is in entries {earlier} and {later} of the commit list: commit everything, or fix the brief',
	wayOut: 'stage the whole of each entry up to one and leave the rest, or commit everything',
} as const

/** The tdd step's reason for a declared partial commit. */
export const COMMIT_SET_TDD_REASON =
	"entry {index} of {of} of the brief's commit list: the receipts prove the lot's last commit"

/** `gate --commit-msg`: its refusals and the fault of a title: `{file}` the message file, `{title}` the one given. */
export const COMMIT_MSG_TEXTS = {
	modeRefusal: 'gate: --commit-msg runs alone, not with --hook, --fast, --full or --release',
	unreadable: 'gate --commit-msg: cannot read the message file {file}',
	title:
		"gate --commit-msg: the title is `{title}`, entry {index} of {of} of the brief's commit list is committed here; expected: {message}",
} as const

/** The refusal text of each reason a partial commit is refused. */
export const COMMIT_SET_REFUSAL_TEMPLATES = {
	split: COMMIT_SET_TEXTS.split,
	reverted: COMMIT_SET_TEXTS.reverted,
	order: COMMIT_SET_TEXTS.order,
	empty: COMMIT_SET_TEXTS.empty,
	'no-base': COMMIT_SET_TEXTS.noBase,
	overlap: COMMIT_SET_TEXTS.overlap,
} as const satisfies Record<RefusedReason, string>

/** What a refusal's paths are joined with. */
export const COMMIT_SET_PATH_SEPARATOR = ', '

/** The comment character git strips with when the repository configures none (or `auto`). */
export const COMMIT_MSG_DEFAULT_COMMENT_CHAR = '#'

/** `commit.cleanup` modes that keep the message's comment lines as written. */
export const COMMIT_MSG_KEEPS_COMMENTS = ['verbatim', 'whitespace', 'scissors']

/** `commit.cleanup` modes that leave a scissors section in the message. */
export const COMMIT_MSG_KEEPS_SCISSORS = ['verbatim', 'whitespace']

/** The refs git keeps while a revert or a cherry-pick commits: the message is git's own, no lot commit. */
export const COMMIT_MSG_SEQUENCER_REFS = ['REVERT_HEAD', 'CHERRY_PICK_HEAD']

/** The scissors line git writes under the comment character `{char}`. */
export const COMMIT_MSG_SCISSORS_LINE =
	'{char} ------------------------ >8 ------------------------'

/** The `GIT_EDITOR` git sets when no editor runs. */
export const COMMIT_MSG_NO_EDITOR = ':'

/** The `commit.cleanup` value that leaves the choice to git. */
export const COMMIT_MSG_DEFAULT_CLEANUP_NAME = 'default'

/** The `commit.cleanup` values git documents, matched exactly (`default` is read apart). */
export const COMMIT_MSG_KNOWN_CLEANUPS = ['strip', 'whitespace', 'verbatim', 'scissors']

/** The cleanup git's `default` stands for, per message source. */
export const COMMIT_MSG_DEFAULT_CLEANUP: Record<MessageSource, string> = {
	editor: 'strip',
	'no-editor': 'whitespace',
	unknown: 'whitespace',
}
