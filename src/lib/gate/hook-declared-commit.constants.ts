import type {
	CleanupFrom,
	CleanupMode,
	MessageSource,
	SharedRefusedReason,
} from './hook-declared-commit.types.ts'

/** The hook's commit-set step (`hook-commit-set.ts`), as its line names it. */
export const COMMIT_SET_STEP = { name: 'commit-set', run: '' } as const

/**
 * The texts of the hook's commit-set step: `{state}` a lot's state, `{index}` an entry's place in the list, `{of}`
 * its length, `{message}` an entry's message, `{paths}` paths, `{entry}` the entry a path belongs to, `{path}` the path two entries share,
 * `{earlier}` and `{later}` the two entries holding it, `{lot}` the lot's name. `unplaced` and `unplacedCommitted` are the texts for one path, `unplacedEach` and `unplacedCommittedEach` for several.
 */
export const COMMIT_SET_TEXTS = {
	whole: 'whole commit',
	declared: 'entry {index} of {of}: {message}',
	throwaway: "a review throwaway: its round's fixes are held when they reach the lot's branch",
	terminal: 'a {state} lot: terminal, nothing lands from it',
	simulated: 'a simulated lot: a rehearsal, its commit list is not judged',
	firstCommit: 'a first commit: no lot base to judge the commit set against',
	merge: "a merge commit: the base's own paths are not the lot's; the next commit is judged",
	handover: 'a hand-over commit: the reviewed folder holds its own commit list',
	split: 'entry {entry} of the commit list is cut in two: {paths} left out',
	reverted:
		'entry {entry} of the commit list: {paths} staged in a state the disk does not hold (on disk as the lot base)',
	order: 'entry {entry} of the commit list is left out while a later entry is committed: {paths}',
	empty:
		'the commit holds no entry of the commit list: entry {entry} is the first to commit, {paths} left out',
	noBase:
		'no base branch: a partial commit cannot be judged ({paths} left out, the first in entry {entry})',
	overlap:
		'{path} is in entries {earlier} and {later} of the commit list: commit everything, or fix the brief',
	unplaced:
		'{paths} in no entry of the commit list: move it into an open entry, or append one, or remove it if it is not meant to be committed: lot brief {lot} --from <file> --by <person or orchestrator> --reason <why>',
	unplacedEach:
		'{paths} in no entry of the commit list: move each into an open entry, or append one, or remove each if it is not meant to be committed: lot brief {lot} --from <file> --by <person or orchestrator> --reason <why>',
	unplacedCommitted:
		"{paths} in no entry of the commit list, committed on the lot's branch already: place it into the last entry: lot brief {lot} --from <file> --by <person or orchestrator> --reason <why>",
	unplacedCommittedEach:
		"{paths} in no entry of the commit list, committed on the lot's branch already: place each into the last entry: lot brief {lot} --from <file> --by <person or orchestrator> --reason <why>",
	wayOut: 'stage the whole of each entry up to one and leave the rest, or commit everything',
	unplacedWayOut: 'place each path in an entry first: the whole commit needs every path placed too',
} as const

/** What the plain and the committed parts of an `unplaced` refusal are joined with. */
export const COMMIT_SET_UNPLACED_SEPARATOR = '; '

/** The tdd step's reason for a declared partial commit. */
export const COMMIT_SET_TDD_REASON =
	"entry {index} of {of} of the brief's commit list: the receipts prove the lot's last commit"

/**
 * `gate --commit-msg`: its refusals and the fault of a title: `{file}` the message file, `{title}` the one given,
 * `{index}` the entry's place in the list, `{of}` its length, `{message}` the entry's message, `{mode}` the cleanup
 * read, `{why}` where it comes from.
 */
export const COMMIT_MSG_TEXTS = {
	modeRefusal: 'gate: --commit-msg runs alone, not with --hook, --fast, --full or --release',
	unreadable: 'gate --commit-msg: cannot read the message file {file}',
	title:
		"gate --commit-msg: the title is `{title}`, entry {index} of {of} of the brief's commit list is committed here; expected: {message} (read under cleanup {mode}: {why}; a --cleanup flag is not visible to the hook)",
} as const

/** Why the cleanup was read, per origin that names the configured value: `{configured}` the value, `{signal}` the source's signal. */
export const COMMIT_MSG_CLEANUP_WHY: Record<Exclude<CleanupFrom, 'default'>, string> = {
	config: 'commit.cleanup={configured}',
	'config-no-editor': 'commit.cleanup={configured}, scissors only with an editor ({signal})',
	'config-unknown': 'commit.cleanup={configured} is not a git value',
}

/** The signal the hook read when no editor runs, per message source. */
export const COMMIT_MSG_SOURCE_SIGNAL: Record<Exclude<MessageSource, 'editor'>, string> = {
	'no-editor': 'GIT_EDITOR=:',
	unknown: 'no editor known: a hand run',
}

/** Why git's default cleanup was read, per message source: the signal the hook read, never a claim beyond it. */
export const COMMIT_MSG_DEFAULT_WHY: Record<MessageSource, string> = {
	editor: "git's default with an editor (GIT_EDITOR not ':')",
	'no-editor': "git's default without an editor (GIT_EDITOR=:)",
	unknown: 'no editor known (a hand run)',
}

/** The refusal text of each reason a partial commit is refused through the shared render (`unplaced` has its own). */
export const COMMIT_SET_REFUSAL_TEMPLATES = {
	split: COMMIT_SET_TEXTS.split,
	reverted: COMMIT_SET_TEXTS.reverted,
	order: COMMIT_SET_TEXTS.order,
	empty: COMMIT_SET_TEXTS.empty,
	'no-base': COMMIT_SET_TEXTS.noBase,
	overlap: COMMIT_SET_TEXTS.overlap,
} as const satisfies Record<SharedRefusedReason, string>

/** What a refusal's paths are joined with. */
export const COMMIT_SET_PATH_SEPARATOR = ', '

/** The comment character git strips with when the repository configures none (or `auto`). */
export const COMMIT_MSG_DEFAULT_COMMENT_CHAR = '#'

/** `commit.cleanup` modes that keep the message's comment lines as written. */
export const COMMIT_MSG_KEEPS_COMMENTS: readonly CleanupMode[] = [
	'verbatim',
	'whitespace',
	'scissors',
]

/** `commit.cleanup` modes that leave a scissors section in the message. */
export const COMMIT_MSG_KEEPS_SCISSORS: readonly CleanupMode[] = ['verbatim', 'whitespace']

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
export const COMMIT_MSG_KNOWN_CLEANUPS = [
	'strip',
	'whitespace',
	'verbatim',
	'scissors',
] as const satisfies readonly CleanupMode[]

/** The cleanup git's `default` stands for, per message source. */
export const COMMIT_MSG_DEFAULT_CLEANUP: Record<MessageSource, CleanupMode> = {
	editor: 'strip',
	'no-editor': 'whitespace',
	unknown: 'whitespace',
}
