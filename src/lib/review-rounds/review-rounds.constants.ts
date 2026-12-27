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
	'fixed <round> [note] --by <who>',
	'accepted <reason>',
	'logged <where>',
] as const

/** The command the review rounds' verbs live under, and the first word of what each prints (`lot <verb>: `). */
export const LOT_COMMAND = 'lot'

/** The verb the station lines and refusals name. */
export const STATION_VERB = 'lot station'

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

/** The options `lot decide` takes followed by a value, without the dashes. */
export const DECIDE_OPTIONS = ['by'] as const

/** The refusal of `--by` on a decision nobody signs (every state but `fixed`): `{verb}` the verb's words. */
export const DECIDE_UNSIGNED_REFUSAL = '{verb}: unknown option --by: only fixed is signed'

/** The row `decisions.md` holds for a signed `fixed`: the finding and the round, never its note. */
export const DECIDE_FIXED_DECISION = 'fixed {id} round {round}'

export const SNAPSHOT_USAGE =
	'lot snapshot: expected <id|folder> --round <n> [--beyond-cap --by <who> --reason <text>]'

/** The flag of `lot snapshot` that takes a round above the cap, without the dashes. */
export const BEYOND_CAP_FLAG = 'beyond-cap'

/** The options `lot snapshot` takes followed by a value, without the dashes. */
export const SNAPSHOT_OPTIONS = ['round', 'by', 'reason'] as const

/** What set the cap a beyond-cap refusal names: the effort alone (D30). */
export const CAP_SOURCE_EFFORT = 'effort {effort}'

/** What set the cap a beyond-cap refusal names: the effort, and the risk class that raised the cap above it (D30). */
export const CAP_SOURCE_EFFORT_CLASS = 'effort {effort}, risk class {class}'

/** The line after a snapshot whose derived class is above the effort's (33L1 D7): the class, its first reason, the cap. */
export const RISK_RAISED_LINE = '! risk class now {class}{reason}: cap {cap}'

/** The first reason of `RISK_RAISED_LINE`, in parentheses after the class. */
export const RISK_RAISED_REASON = ' ({reason})'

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

/** The form of a reopen round's file diff, and of one of its new files. */
export const REOPEN_DELTA_SUPERSEDED_FORM = 'superseded head → worktree'
export const REOPEN_DELTA_NEW_FORM = 'new → worktree'

/** The missing side of a diff. */
export const NO_FILE = '/dev/null'

/** The line that heads each file of the fix diff's text. */
export const DELTA_FILE_MARK = '──'

/** The mode `git ls-tree` gives a submodule's gitlink. */
export const GITLINK_MODE = '160000 '

/** The review line's independent part from a `lot verify` line after the last snapshot (FIX-review-verify). */
export const INDEPENDENT_VERIFY_DETAIL = 'independent review: verified by {by}'

/** The refusals of a station start or a finding taking a round it may not (LEH-SKW A4); `{verb}` first. */
export const ROUND_REFUSALS = {
	required: 'lot station: --round <n> is required for {station}',
	notCurrent: '{verb}: round {round} is not the current round (highest snapshot round {highest})',
	notReviewed: '{verb}: round {round} is not the current round (highest reviewed round {highest})',
	noReviewer:
		'lot station: {station} for round {round} needs a completed reviewer run of round {round}',
	runAlready: '{verb}: round {round} was run already ({station} completed at {at})',
	passedRound:
		'{verb}: round {round} was passed (reviewer ended {ended}, no reviewer word); round {next} is next: {route}',
	noDisagreement:
		"lot station: adjudicator for round {round} needs the fixer's disagreement in round {round}",
	beyondIndependent:
		"{verb}: round {round} is beyond the independent review's rounds ({last} + {count} independent passes)",
} as const

/** The highest round of a lot with no snapshot or reviewed round yet, as a round refusal names it. */
export const NO_ROUND_YET = 'none'

/** The rounds list of `DECIDE_REFUSALS.fixedNoSuchRound` when the folder holds no snapshot. */
export const NO_SNAPSHOT_ROUNDS = 'none'

/** The separator of the rounds list of `DECIDE_REFUSALS.fixedNoSuchRound`. */
export const ROUNDS_LIST_SEPARATOR = ', '

/** The card's flag of a ledger row whose `fixed <n>` names no round that verified something (LEH-SKW A5, D4). */
export const FIXED_NO_SUCH_ROUND_FLAG = 'fixed {round} (no such round)'

/** The cap lines without their verb: what a refusal names beyond its own verb (`{verb}: ` + the body). */
export const CAP_BODIES = {
	beyondCap:
		'round {round} is beyond the cap of {cap} ({capSource}): a further round needs lot snapshot {folder} --round {round} --beyond-cap --by <person> --reason <text>, from the main checkout',
	noEffort:
		'round {round} is beyond the cap of {cap} (no effort recorded): dialecte lot risk {folder} --effort low|medium|high --by <who>',
} as const

/**
 * The refusals of a round above the cap, and of a decision read as a go-ahead; `{verb}` the verb refused. `beyondCap`:
 * a round above the cap of a recorded effort refused without the go-ahead. `noEffort`: a round above the cap of 1
 * when no effort is recorded (33L1 D3), a person's effort being the way past it. `withinCap`: `--beyond-cap` given
 * for a round the cap allows. `choiceGoAhead`: `lot choice` refusing a decision the go-ahead reader would read as a
 * beyond-cap go-ahead (LEH-SKW A4).
 */
export const CAP_REFUSALS = {
	beyondCap: `{verb}: ${CAP_BODIES.beyondCap}`,
	noEffort: `{verb}: ${CAP_BODIES.noEffort}`,
	withinCap: 'lot snapshot: round {round} is within the cap of {cap}: drop --beyond-cap',
	choiceGoAhead:
		'lot choice: a beyond-cap go-ahead is written by lot snapshot {folder} --round <n> --beyond-cap --by <person> --reason <text>',
} as const

/** `lot choice` refusing a decision the store-lot guard would read as a not-a-lot go-ahead (SGN-1). */
export const CHOICE_NOT_A_LOT_REFUSAL =
	'lot choice: a decision that reads as a not-a-lot go-ahead is written by handover run --not-a-lot alone: nothing written'

/** The refusals of `lot choice` read in `record.ts`; `{usage}` the usage line. */

export const CHOICE_REFUSALS = {
	notOneLine: '{usage} (the decision and --by are one line each)',
} as const

/** The success line of `lot choice`. */
export const CHOICE_LINES = {
	written: '{verb}: by {by} - {path}',
} as const

/** The refusals of `lot finding` read in `record.ts`; `{usage}` the usage line. */
export const FINDING_REFUSALS = {
	notOneLine: '{usage} (the finding and --at are one non-empty line each)',
} as const

/** The success line of `lot finding`. */
export const FINDING_LINES = {
	open: '{verb}: {id} open - {path}',
} as const

/** The fallback of the ledger's id list in an unknown-id refusal when the ledger holds no finding. */
export const LEDGER_HOLDS_NONE = 'no finding'

/**
 * The refusals of `lot decide <id> <state>`. `fixedNoSuchRound`: `fixed <n>` naming a round that verified nothing
 * (LEH-SKW A5).
 */
export const DECIDE_REFUSALS = {
	noLedger: '{verb}: no findings ledger {ledger}: lot finding writes the first finding',
	unknownId: '{verb}: unknown finding id {id}; the ledger holds {known}',
	raisedRound:
		'{verb}: {id} was raised in round {round}: the round that verified its fix comes after it',
	fixedNoSuchRound:
		'lot decide: fixed {round}: round {round} has no snapshot in {folder} and is not one of the {count} independent rounds after round {last} (rounds: {rounds})',
} as const

/** The success line of `lot decide`. */
export const DECIDE_LINES = {
	written: '{verb}: {id} {written} - {path}',
} as const

/** The refusals of `lot snapshot`; `roundTaken` has no verb prefix (the caller joins it). */
export const SNAPSHOT_REFUSALS = {
	noWorkTree: "{verb}: {cwd} is in no git work tree: run lot snapshot inside the lot's worktree",
	roundTaken: '{path} exists already: round {round} was taken',
} as const

/** The programming error of a copy asked for without the run lock held: `{folder}` the folder snapshotted. */
export const SNAPSHOT_RUN_LOCK_NOT_HELD =
	'a snapshot of {folder} was asked for without the run lock held: a programming error'

/** The success line of `lot snapshot`. */
export const SNAPSHOT_LINES = {
	taken: '{verb}: round-{round} - {copied} copied, {deleted} deleted, base {base} - {folder}',
} as const

/** The refusals of a hand-over folder or a worktree the review rounds cannot read (the caller joins the verb). */
export const WORKTREE_STATE_REFUSALS = {
	insideGitFolder:
		'{folder} is inside the git folder {gitFolder}: a hand-over folder stays outside every repository',
	insideRepository:
		'{folder} is inside the repository {top}: a hand-over folder stays outside every repository',
	nestedRepository:
		'{repositories} in {root}: a nested repository or a submodule is no file of the lot',
} as const
