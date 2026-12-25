/** The names and wordings of the gate and rules records, and of the card's gate lines read from them. */

import type { GateRecordMode } from './gate-records.types.ts'

/** The record of `dialecte gate --<mode>` in the worktree's git folder; `{mode}` is `fast` or `full`. */
export const GATE_RECORD_FILE = 'dialecte-gate-{mode}.json'

/** The record of `dialecte rules` on the changed files, in the worktree's git folder. */
export const RULES_RECORD_FILE = 'dialecte-rules.json'

/** The name of the gate's first `--fast` step: the worktree's hygiene. */
export const HYGIENE_STEP_NAME = 'hygiene'

/** The gate steps that are no steps of the record: the worktree's hygiene. */
export const UNRECORDED_STEPS: readonly string[] = [HYGIENE_STEP_NAME]

/** A path no state hash holds: the orchestrator's `.dialecte/` folder, at any depth. */
export const STATE_EXCLUDED_PATTERN = /(^|\/)\.dialecte\//

/** The third entry of a scoped step in a gate command hash: `[name, run, "scoped"]`. */
export const SCOPED_STEP_HASH_MARK = 'scoped'

/**
 * The last entry of a step that does not run as listed, in a gate command hash: `[name, run, "unwired"]`, or
 * `[name, run, "opted-out"]` (the reason never enters). A step with neither hashes as `[name, run]`.
 */
export const STEP_WIRING_HASH_MARKS = { unwired: 'unwired', optedOut: 'opted-out' } as const

/** A gate step whose command checks the rules (`dialecte rules`): its key folds in the machine's lists. */
export const RULES_STEP_PATTERN = /\brules\b/

/** A gate step whose command runs the type bench (`npm run type-bench:check`): the change base reaches it alone. */
export const TYPE_BENCH_STEP_PATTERN = /\btype-bench\b/

/** The folder (in the system's temporary folder) a commit's index is copied to for `git write-tree`. */
export const COMMIT_INDEX_FOLDER_PREFIX = 'dialecte-commit-index-'

/** The folder (in the system's temporary folder) the state hash's index of its own is built in. */
export const STATE_INDEX_FOLDER_PREFIX = 'dialecte-state-index-'

/** The mark each card gate status prints. */
export const CARD_GATE_MARKS = { passed: '✓', warning: '!', failed: '✗' } as const

/** Between the parts of a gate line's detail. */
export const DETAIL_SEPARATOR = ' · '

/** The name of the card's line when no gate record exists. */
export const GATE_LINE_NAME = 'gate'

/** The names of the rules and review lines. */
export const RULES_LINE_NAME = 'rules'
export const REVIEW_LINE_NAME = 'review'

/**
 * The warning row of a run that spanned a sleep of the machine: `! slept <duration> during <run>`, the run being
 * `gate --<mode>` for a gate record, `handover run` for a hand-over folder's run record.
 */
export const SLEPT_LINE_NAME = 'slept'
export const SLEPT_LINE_DETAIL = '{duration} during {run}'
export const SLEPT_GATE_RUN = 'gate --{mode}'
export const SLEPT_HANDOVER_RUN = 'handover run'

/** The card's line of a contributor without a contrib record of the checked tree, and its detail. */
export const CONTRIB_LINE_NAME = 'contrib'
export const CONTRIB_NEVER_RUN_DETAIL = 'never run: dialecte contrib'
/** A contrib row of the worktree's last record of the same tree, made at another HEAD than the lots file's. */
export const CONTRIB_HEAD_MOVED_SUFFIX = ' (HEAD moved since: run dialecte contrib again)'
/** A contrib row of the worktree's last record of the same tree and HEAD, against another install or other rows. */
export const CONTRIB_KEY_CHANGED_SUFFIX = ' (the install or the contrib rows changed since)'

/** A gate (or rules) never run on the worktree. */
export const NEVER_RUN_DETAIL = 'never run on this tree'

/** A scoped step's selection on its card line: `{ids}` joined by `, `, `{base}` the short base it selected against. */
export const SELECTED_DETAIL = 'selected {ids} since {base}'

/** A scoped step that selected nothing: `{paths}` how many changed paths it judged (`3 paths`). */
export const NOTHING_SELECTED_DETAIL = 'nothing selected since {base} ({paths})'

/** Between the ids of `SELECTED_DETAIL`. */
export const SELECTED_ID_SEPARATOR = ', '

/** After a selection made at an older base than the card's, an ancestor of it, on the tree the card checks. */
export const OLDER_BASE_SUFFIX = ' (older base)'

/** After a line of a record whose base is no ancestor of the card's: it no longer answers (stale). */
export const BASE_MOVED_SUFFIX = ' (the base moved since)'

/** The base a commit hook's record says its hook used: `{base}` short. */
export const HOOK_BASE_DETAIL = 'base {base}'

/** The card's failed gate line of a config the cli cannot run: `{message}` is the `GateConfigError`'s. */
export const INVALID_GATE_CONFIG_DETAIL = 'invalid gate config: {message}'

/** The card's failed `gate` row when the gate base is refused; `{message}` is the refusal. */
export const GATE_BASE_PROBLEM_DETAIL = 'gate base: {message}'

/** The required row of a release hand-over (`handover write --release`), apart from contrib's `release` row. */
export const GATE_RELEASE_LINE_NAME = 'gate release'

/** The `gate release` row when a green release record of the checked tree holds the current release key. */
export const RELEASE_GREEN_DETAIL = 'green on this tree'

/** The `gate release` row of a failed release record of the checked tree: `{step}` the step it failed at. */
export const RELEASE_FAILED_DETAIL = 'failed at {step}'

/** The end of a failed step's card row: `{count}` files it named failing, `{paths}` the first ones (and how many more). */
export const FAILING_DETAIL = 'failing {count}: {paths}'

/** How many of a failed step's failing files its card row names. */
export const FAILING_PATHS_SHOWN = 3

/** After the paths a failed step's card row names, when it named more: `{more}` how many. */
export const FAILING_MORE = '+{more} more'

/** Between the paths of `FAILING_DETAIL`. */
export const FAILING_PATH_SEPARATOR = ', '

/** The card row of a step that failed in parallel and passed on its serial rerun: `{count}` the flaky files. */
export const FLAKY_DETAIL = '{count} flaky, passed serially'

/** Before `FLAKY_DETAIL`: the tests that passed in parallel. */
export const FLAKY_PASSED_DETAIL = '{passed} passed'

/** The end of a gate line's detail read from a commit hook's record. */
export const HOOK_RECORD_DETAIL = 'commit hook'

/** The note of a hook's test step that `gate --hook` answered from a green record: `{command}` the command that wrote it. */
export const HOOK_REUSED_NOTE = 'reused {command} of {at} (HEAD {head})'

/** The same note when the hook's line names no mode this cli knows. */
export const HOOK_REUSED_NOTE_NO_MODE = 'reused a gate run of {at} (HEAD {head})'

/** The detail of the card's line for a hook's test step answered from a green record. */
export const HOOK_REUSED_DETAIL = 'reused by the hook'

/** The mode of the record `handover run` writes for a commit's hook. */
export const HOOK_RECORD_MODE = 'hook'

/** The mode of the record `gate --hook` writes of its own run: each hook step, answered or run. */
export const HOOK_GATE_RECORD_MODE = 'hook-gate'

/**
 * The variable a rehearsal hands its commits' hooks: the absolute git common dir of the rehearsed repository, whose
 * store the hook reads and writes instead of the clone's own.
 */
export const CHECK_STORE_VARIABLE = 'DIALECTE_CHECK_STORE'

/** The mode of the record `gate --release` writes (`dialecte-gate-release.json`). */
export const RELEASE_RECORD_MODE = 'release'

/** Every mode a gate record is written in: one record file of each in a worktree's git folder. */
export const GATE_RECORD_MODES = [
	'fast',
	'full',
	RELEASE_RECORD_MODE,
	HOOK_RECORD_MODE,
	HOOK_GATE_RECORD_MODE,
	'contrib',
] as const

/** The command that writes a record of each mode: what a reuse note names. */
export const RECORD_MODE_COMMANDS: Record<GateRecordMode, string> = {
	fast: 'gate --fast',
	full: 'gate --full',
	release: 'gate --release',
	hook: 'gate --hook',
	'hook-gate': 'gate --hook',
	contrib: 'contrib',
}

/** After a record's detail when its state hash is not the worktree's now. */
export const TREE_CHANGED_SUFFIX = ' (the tree changed since)'

/** A skipped step: `{reason}` in a few words. */
export const NOT_RUN_HERE_DETAIL = 'not run here ({reason})'

/**
 * A step of a gate record of another tree that the standing hook record of the checked tree superseded but did not
 * run (no step of its name, no test step answering a test step): it warns, never blocks.
 */
export const NOT_RUN_ON_CHECKED_TREE_DETAIL = 'not run on the merged tree'

/**
 * The same step when the tree checked is the worktree's own (a hand-over that merges nothing): the standing hook
 * record of that tree did not run it.
 */
export const NOT_RUN_BY_HOOK_DETAIL = 'not run by the commit hook on this tree'

/** How the card says a recorded step that ran an npm script the package lacks. */
export const NOT_WIRED_DETAIL = 'not wired (no npm script)'

/** How the card says an unwired step that failed its run: `{label}` the run's opt-out key (`dialecte.gate.skip`, `dialecte.contrib.skip`). */
export const NOT_WIRED_FAILED_DETAIL = 'not wired (no npm script; or {label})'

/** How the card says a default step the package opted out of; `{reason}` is the package's own. */
export const OPTED_OUT_DETAIL = 'opted out: {reason}'

/** A step the gate did not run because an earlier one failed. */
export const NOT_RUN_DETAIL = 'not run (an earlier step failed)'

/** The gate's reason for a step whose npm script is missing, and how the card says it. */
export const MISSING_SCRIPT_PATTERN = /^no npm script "(.+)"$/
export const MISSING_SCRIPT_DETAIL = 'no $1 script'

/** The review line when the hand-over folder holds no findings ledger. */
export const NO_LEDGER_DETAIL = 'no findings ledger'

/** A findings ledger holding no row yet: nothing recorded, so nothing approved. */
export const NO_FINDINGS_DETAIL = 'no findings recorded'

/** The review line when no row is open: a release hand-over's line, as before the independent review (33L1 Q13). */
export const REVIEW_APPROVED_DETAIL = 'approved · findings ledger'

/** The review line's last part when no row is open (33L1 D24.7). */
export const REVIEW_APPROVED_PART = 'approved'

/** The review line when no independent review follows the last snapshot (33L1 D18). */
export const NO_INDEPENDENT_REVIEW_DETAIL = 'no independent review after round {round}'

/** The review line of a lot with step events and no review round snapshot: the ledger stands in for none (R1-6). */
export const NO_REVIEW_SNAPSHOT_DETAIL =
	'no review round snapshot: dialecte lot snapshot {id} --round 1'

/** The card's line of the changes after the last snapshot (33L1 6b), and the `verify` guard's first words. */
export const LATE_FIXES_LINE_NAME = 'late fixes'

/** Late fixes nobody verified: the guard's detail, the card's first part. */
export const LATE_FIXES_UNVERIFIED_DETAIL = 'unverified since round {round}'

/** The card's part after `LATE_FIXES_UNVERIFIED_DETAIL`: the files that differ, the command that verifies them. */
export const LATE_FIXES_VERIFY_COMMAND_DETAIL =
	' ({files}): dialecte lot verify {id} --by <who> --note <text>'

/** Late fixes verified by `lot verify` of the current tree. */
export const LATE_FIXES_VERIFIED_DETAIL = 'verified by {by}: {note}'

/** A last snapshot taken by an older cli: no state to compare (33L1 Q15). */
export const LATE_FIXES_NOT_CHECKED_DETAIL = 'not checked (round {round} has no state)'

/** The `verify` guard's detail when the tree is the last snapshot's, or no snapshot stands. */
export const NO_LATE_FIXES_DETAIL = 'no late fixes'

/** The review rounds counted: `1 review round`, `2 review rounds`. */
export const REVIEW_ROUND_COUNT = { one: '{count} review round', many: '{count} review rounds' }

/** The rounds part within the cap. */
export const REVIEW_ROUNDS_OF_CAP_DETAIL = '{rounds} of {cap}'

/** The rounds part beyond the cap, each round above it with its go-ahead row. */
export const REVIEW_ROUNDS_GO_AHEAD_DETAIL = '{rounds} (cap {cap}, {goAheads})'

/** One go-ahead of the rounds part, and the separator between two. */
export const REVIEW_GO_AHEAD_DETAIL = 'round {round} by {by}'
export const REVIEW_GO_AHEAD_SEPARATOR = ', '

/** The rounds part beyond the cap when a round above it has no go-ahead row (a warning: the line's mark says it). */
export const REVIEW_ROUNDS_NO_GO_AHEAD_DETAIL = '{rounds}, cap {cap}, no go-ahead recorded'

/** The rounds part of a lot whose effort is not recorded. */
export const REVIEW_ROUNDS_NO_EFFORT_DETAIL = '{rounds} (no effort recorded)'

/** The name of the card's effort line (33L1 D20). */
export const EFFORT_LINE_NAME = 'effort'

/** The card line naming a lot's scope changes (FIX-lot-scope D8). */
export const SCOPE_LINE_NAME = 'scope'

/** The card's `conflicts` line (33CO 4.6): one part per comparison the forecast does not clear, joined. */
export const FORECAST_LINE_NAME = 'conflicts'
export const FORECAST_LINE_PART = '{against}: {hold} ({age})'
export const FORECAST_LINE_SEPARATOR = '; '

/** A part of the card's `scope` line per open lot whose scope meets the lot's, with the pair's forecast. */
export const SCOPE_SHARES_PART = 'shares {met} with {lot} ({forecast})'
export const SCOPE_SHARES_FORECAST = 'forecast {verdict}, {age}'
export const SCOPE_SHARES_NO_FORECAST = 'no forecast yet'

/** The effort line: the effort, the risk class part and the rounds against the cap. */
export const EFFORT_LINE_DETAIL = '{effort} · {riskClass} · {rounds} of {cap}'

/** The risk class part of the effort line: the last derived class, where it was derived and its first reason. */
export const EFFORT_CLASS_DETAIL = 'risk class {class} at {from}{reason}'

/** The first reason of `EFFORT_CLASS_DETAIL`, in parentheses. */
export const EFFORT_CLASS_REASON = ' ({reason})'

/** The risk class part when no derived line stands. */
export const EFFORT_CLASS_UNKNOWN_DETAIL = 'risk class unknown'

/** Where a derived line was made, as the effort line names it. */
export const EFFORT_DERIVED_FROM_WORDS = {
	start: 'start',
	snapshot: 'snapshot',
	'handover-write': 'handover write',
} as const

/**
 * The effort line of an effort below the derived class (a warning), with its go-ahead (who recorded the effort and
 * why, else none recorded); the line name `effort` prints first.
 */
export const EFFORT_BELOW_DETAIL = '{effort} below risk class {class}{goAhead}'

/** The effort line when no effort is recorded. */
export const EFFORT_NONE_DETAIL = 'no effort recorded'

/** The independent review part: the verdict of its end, or its rounds in the ledger. */
export const INDEPENDENT_VERDICT_DETAIL = 'independent review {verdict}'

/** The review line when the independent review's last end asks for fixes (row 16b): the fixer is next. */
export const INDEPENDENT_ASKS_FIXES_DETAIL =
	'independent review asks for fixes: dialecte lot station {id} start fixer'
export const INDEPENDENT_LEDGER_ROUND_DETAIL = 'independent review: round {first} in the ledger'
export const INDEPENDENT_LEDGER_ROUNDS_DETAIL =
	'independent review: rounds {first}-{last} in the ledger'

/** The ledger states that leave a finding open. */
export const OPEN_LEDGER_STATES: readonly string[] = ['open', 'fix to verify', 'fix-to-verify']

/** The severity whose open rows only warn. */
export const NIT_SEVERITY = 'nit'

/** A review round's snapshot folder in the hand-over folder: `round-<n>`. */
export const ROUND_FOLDER_PATTERN = /^round-([1-9]\d*)$/

/** The folder of the records by tree, in the repository's common git folder: `<tree>.json` inside. */
export const CHECK_STORE_FOLDER = 'dialecte-checks'

/** A check key's `lockHash` when the checked tree holds no package-lock.json. */
export const NO_LOCK_KEY = 'none'

/** A dependency installed from a folder of the machine: `"file:../core"`. */
export const FILE_DEPENDENCY_PREFIX = 'file:'

/** The folders of a `file:` dependency its fingerprint leaves out: its own installs and git folder. */
export const LINKED_SKIPPED_FOLDERS: readonly string[] = ['node_modules', '.git']

/** The package.json fields whose `file:` dependencies a check key fingerprints. */
export const LINKED_DEPENDENCY_FIELDS = [
	'dependencies',
	'devDependencies',
	'optionalDependencies',
] as const

/** The origin of a hook record a rehearsal made in its scratch clone. */
export const REHEARSAL_ORIGIN = 'rehearsal'

/** The end of a card gate line read from a rehearsal's record. */
export const REHEARSAL_RECORD_DETAIL = 'rehearsal'

/** The end of a card gate line read from a record made at another commit than HEAD. */
export const RECORD_FROM_DETAIL = 'from {head}'

/** The line before the steps a green record of the same check answers: `{command}` is `gate --full` or `contrib`. */
export const RECORD_REUSED_LINE = 'reused: {command} green on this tree at {at} (HEAD {head})'

/** What a gate says when its run is not stored because a linked dependency changed while its steps ran. */
export const RUN_NOT_STORED_LINE =
	'not stored for reuse: a linked dependency changed while the steps ran'

/** How many characters of a sha or tree id the reuse lines and the card's record suffixes show. */
export const SHORT_SHA_LENGTH = 12

/** A segment of a package.json `files` entry npm reads as a glob: the walk starts before it. */
export const PACKAGE_FILES_GLOB_PATTERN = /[*?[\]{}]/

/** A package.json `files` entry that excludes paths from what npm packs. */
export const PACKAGE_FILES_EXCLUSION_PREFIX = '!'

/** The fields of a check key, each a string: a stored record's key is checked against them. */
export const CHECK_KEY_FIELDS = ['tree', 'lockHash', 'commandHash', 'linked'] as const

/** The card's design line (DESIGN-GATE section 4). */
export const DESIGN_LINE_NAME = 'design'

/** A design line's detail when the design does not let the lot go on: `{words}` its state, `{reasons}`, `{next}`. */
export const DESIGN_LINE_DETAIL = '{words}{reasons}: {next}'

/** The first number a gate sequence gives: a record numbered below it carries no number. */
export const FIRST_GATE_SEQ = 1
