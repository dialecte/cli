/** The names, spellings and usages of a lot's review rounds: the findings ledger, the snapshots, the fix diff. */

/** The findings ledger's file name in the hand-over folder. */
export const LEDGER_FILE = 'findings-ledger.md'

/** The ledger table's header row and separator, each followed by a line feed. */
export const LEDGER_TABLE_HEAD =
	'| id | round | severity | file:line | finding | state |\n|---|---|---|---|---|---|\n'

/** The severities `lot finding` accepts, each with how it is written in the ledger. */
export const SEVERITY_SPELLINGS: Readonly<Record<string, string>> = {
	blocking: 'blocking',
	'should-fix': 'should fix',
	'should fix': 'should fix',
	nit: 'nit',
}

/** A finding id: `R<round>-<number>`. */
export const FINDING_ID_PATTERN = /^R(\d+)-(\d+)$/

/** A round: a positive integer, no sign, no leading zero. */
export const ROUND_PATTERN = /^[1-9]\d*$/

/** A cell separator of a ledger row: a `|` not escaped by a backslash. */
export const CELL_SEPARATOR_PATTERN = /(?<!\\)\|/

/** A line break, refused inside a ledger value. */
export const LINE_BREAK_PATTERN = /[\r\n]/

/** The decision states, as `lot decide` takes them. */
export const DECISION_STATES = [
	'open',
	'fix-to-verify',
	'fixed <round> [note]',
	'accepted <reason>',
	'logged <where>',
] as const

/** The command the review rounds' verbs live under, and the first word of what each prints (`lot <verb>: `). */
export const LOT_COMMAND = 'lot'

export const CHOICE_USAGE = 'lot choice: expected <id|folder> --by <who> <decision>'

/** The options `lot choice` takes followed by a value, without the dashes. */
export const CHOICE_OPTIONS = ['by'] as const

/** The file of the decisions made outside the findings ledger, in the hand-over folder. */
export const DECISIONS_FILE = 'decisions.md'

/** The first header cell of the decisions table. */
export const DECISIONS_FIRST_CELL = 'decision'

/** The decisions table's header row and separator, each followed by a line feed. */
export const DECISIONS_TABLE_HEAD = '| decision | by | when |\n|---|---|---|\n'

export const FINDING_USAGE =
	'lot finding: expected <id|folder> --round <n> --severity <blocking|should-fix|nit> --at <file:line> <finding>'

export const DECIDE_USAGE = `lot decide: expected <id|folder> <finding> <state...>; states: ${DECISION_STATES.join(', ')}`

export const SNAPSHOT_USAGE =
	'lot snapshot: expected <id|folder> --round <n> [--beyond-cap --by <who> --reason <text>]'

/** The flag of `lot snapshot` that takes a round above the cap, without the dashes. */
export const BEYOND_CAP_FLAG = 'beyond-cap'

/** The options `lot snapshot` takes followed by a value, without the dashes. */
export const SNAPSHOT_OPTIONS = ['round', 'by', 'reason'] as const

/** A round above the cap of a recorded effort refused without the go-ahead; `{verb}` the verb refused (`lot snapshot`). */
export const BEYOND_CAP_REFUSAL =
	'{verb}: round {round} is beyond the cap of {cap} ({capSource}): a further round needs lot snapshot {folder} --round {round} --beyond-cap --by <person> --reason <text>, from the main checkout'

/** What set the cap a beyond-cap refusal names: the effort alone (D30). */
export const CAP_SOURCE_EFFORT = 'effort {effort}'

/** What set the cap a beyond-cap refusal names: the effort, and the risk class that raised the cap above it (D30). */
export const CAP_SOURCE_EFFORT_CLASS = 'effort {effort}, risk class {class}'

/** A round above the cap of 1 refused when no effort is recorded (33L1 D3): a person's effort is the way past it. */
export const NO_EFFORT_CAP_REFUSAL =
	'{verb}: round {round} is beyond the cap of {cap} (no effort recorded): dialecte lot risk {folder} --effort low|medium|high --by <who>'

/** The line after a snapshot whose derived class is above the effort's (33L1 D7): the class, its first reason, the cap. */
export const RISK_RAISED_LINE = '! risk class now {class}{reason}: cap {cap}'

/** The first reason of `RISK_RAISED_LINE`, in parentheses after the class. */
export const RISK_RAISED_REASON = ' ({reason})'

/** `--beyond-cap` given for a round the cap allows. */
export const WITHIN_CAP_REFUSAL =
	'lot snapshot: round {round} is within the cap of {cap}: drop --beyond-cap'

/** The go-ahead row written to `decisions.md` before a round above the cap (its prefix is what a retry matches). */
export const BEYOND_CAP_DECISION = 'round {round} beyond the cap of {cap}: {reason}'

/**
 * An option holding a word of the machine's forbidden list (shared by `lot snapshot` and `lot verify`); the word
 * itself is never echoed.
 */
export const FORBIDDEN_WORD_REFUSAL = 'lot {verb}: {option} holds a forbidden word: nothing written'

/** The schema of `round-<n>.state`. */
export const ROUND_STATE_SCHEMA = 1

export const VERIFY_USAGE = 'lot verify: expected <id|folder> --by <who> --note <text>'

/** The options `lot verify` takes followed by a value, without the dashes. */
export const VERIFY_OPTIONS = ['by', 'note'] as const

/** How many characters of the state hash the `lot verify` line prints. */
export const VERIFY_SHOWN_STATE_LENGTH = 12

/** The schema of a `verify.jsonl` line. */
export const VERIFY_LINE_SCHEMA = 1

/** `lot verify` before any `round-<n>/` snapshot. */
export const NOTHING_LATE_REFUSAL = 'lot verify: nothing is late before the first snapshot'

/**
 * Why a store lot has no tree for `lot verify`, `lot snapshot` or `lot delta` to read (SAFE 3.6): `{lot}` the lot's
 * name, `{worktree}` the path its identity names.
 */
export const LOT_TREE_REFUSALS = {
	none: 'lot {lot} has no worktree (a simulated lot): no tree to read, nothing written',
	gone: "lot {lot}'s worktree {worktree} is no git work tree: no tree to read, nothing written",
} as const

export const DELTA_USAGE =
	'lot delta: expected <id|folder> --round <n> (n >= 2: round 1 is a full review) [--worktree] [--json]'

/** The options each verb takes followed by a value, without the dashes. */
export const FINDING_OPTIONS = ['round', 'severity', 'at'] as const
export const ROUND_OPTIONS = ['round'] as const

/** Every option a review rounds' verb takes followed by a value: what skips to the folder word, the first positional one. */
export const REVIEW_ROUND_VALUE_OPTIONS: readonly string[] = [
	...new Set([
		...FINDING_OPTIONS,
		...CHOICE_OPTIONS,
		...ROUND_OPTIONS,
		...SNAPSHOT_OPTIONS,
		...VERIFY_OPTIONS,
	]),
]

/** The flags `lot delta` takes, without the dashes. */
export const DELTA_FLAGS = ['worktree', 'json'] as const

/** The suffix of the names a snapshot is built under before its final rename. */
export const PARTIAL_SUFFIX = '.partial'

/** Diff options that keep git's own plain diff whatever the repository or the user configured. */
export const PLAIN_DIFF_OPTIONS = ['--no-color', '--no-ext-diff', '--no-textconv'] as const

/** The missing side of a diff. */
export const NO_FILE = '/dev/null'

/** The line that heads each file of the fix diff's text. */
export const DELTA_FILE_MARK = '──'

/** The mode `git ls-tree` gives a submodule's gitlink. */
export const GITLINK_MODE = '160000 '

/** The review line's independent part from a `lot verify` line after the last snapshot (FIX-review-verify). */
export const INDEPENDENT_VERIFY_DETAIL = 'independent review: verified by {by}'

/** `lot choice` refusing a decision the go-ahead reader would read as a beyond-cap go-ahead (LEH-SKW A4). */
export const CHOICE_GO_AHEAD_REFUSAL =
	'lot choice: a beyond-cap go-ahead is written by lot snapshot {folder} --round <n> --beyond-cap --by <person> --reason <text>'

/** The refusals of a station start or a finding taking a round it may not (LEH-SKW A4); `{verb}` first. */
export const ROUND_REFUSALS = {
	required: 'lot station: --round <n> is required for {station}',
	notCurrent: '{verb}: round {round} is not the current round (highest snapshot round {highest})',
	notReviewed: '{verb}: round {round} is not the current round (highest reviewed round {highest})',
	noReviewer:
		'lot station: {station} for round {round} needs a completed reviewer run of round {round}',
	runAlready: '{verb}: round {round} was run already ({station} completed at {at})',
	noDisagreement:
		"lot station: adjudicator for round {round} needs the fixer's disagreement in round {round}",
	beyondIndependent:
		"{verb}: round {round} is beyond the independent review's rounds ({last} + {count} independent passes)",
} as const

/** The highest round of a lot with no snapshot or reviewed round yet, as a round refusal names it. */
export const NO_ROUND_YET = 'none'

/** `lot decide fixed <n>` naming a round that verified nothing (LEH-SKW A5). */
export const FIXED_NO_SUCH_ROUND_REFUSAL =
	'lot decide: fixed {round}: round {round} has no snapshot in {folder} and is not one of the {count} independent rounds after round {last} (rounds: {rounds})'

/** The rounds list of `FIXED_NO_SUCH_ROUND_REFUSAL` when the folder holds no snapshot. */
export const NO_SNAPSHOT_ROUNDS = 'none'

/** The separator of the rounds list of `FIXED_NO_SUCH_ROUND_REFUSAL`. */
export const ROUNDS_LIST_SEPARATOR = ', '

/** The card's flag of a ledger row whose `fixed <n>` names no round that verified something (LEH-SKW A5, D4). */
export const FIXED_NO_SUCH_ROUND_FLAG = 'fixed {round} (no such round)'
