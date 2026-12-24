/**
 * The gate sequence's counter, in the git common dir of its store: the last number given to a gate record, as
 * decimal text.
 */
export const GATE_SEQUENCE_FILE = 'dialecte-gate-sequence'

/** The lock of the gate sequence, beside its counter: a hold numbers, writes and folds under it. */
export const GATE_SEQUENCE_LOCK_FILE = 'dialecte-gate-sequence.lock'

/** How long, in milliseconds, a hold waits for a live holder of the sequence's lock before it is refused. */
export const GATE_SEQUENCE_WAIT_MS = 30_000

/** A hold refused: `{lock}` the lock's path, `{pid}` its live holder, `{seconds}` the wait. */
export const GATE_SEQUENCE_HELD = '{lock} is held by pid {pid} for over {seconds} s'

/** A hold refused: `{file}` the counter, missing or damaged, `{highest}` the highest number a record carries. */
export const GATE_SEQUENCE_DAMAGED =
	'{file} is missing or damaged, yet gate records reach {highest}: restore it to at least that'

/** A store other than the repository's given in a lot's own worktree. */
export const GATE_SEQUENCE_LOT_STORE =
	"a lot worktree uses the repository's check store; unset DIALECTE_CHECK_STORE"

/** A run whose record could not be numbered or folded: `{why}` a refusal, or the fold's reason without its `! `. */
export const GATE_SEQUENCE_NOT_ON_RECORD = '! {why}: this run is not on record'

/** The start of a `!` line: a reason said in a not-on-record line drops it, so that line holds one `!`. */
export const WARNING_LINE_PREFIX = '! '

/** A run refused before its steps: `{command}` `gate` or `contrib`, `{why}` the refusal. */
export const GATE_SEQUENCE_NOTHING_RUN = '{command}: {why}: nothing run'

/** The counter's text: a non-negative integer, in decimal. */
export const COUNTER_PATTERN = /^\d+$/

/** The end of the name of a store file holding a tree's records. */
export const JSON_FILE_SUFFIX = '.json'

/** The folder of the common dir holding each linked worktree's git folder. */
export const WORKTREES_FOLDER = 'worktrees'

/** The place of the mode in the name of a worktree's gate record file (`GATE_RECORD_FILE`). */
export const MODE_PLACEHOLDER = '{mode}'

/** The refusal of a hold whose lock is no longer this process's: its run is not on record. */
export const GATE_SEQUENCE_LOST = 'the gate sequence lock is no longer held by this run'

/** The refusal of a hold whose live holder recorded no start time: `{pid}` the holder, `{lock}` the lock's path, `{seconds}` the wait. */
export const GATE_SEQUENCE_HELD_UNCONFIRMED =
	'{lock} is held by pid {pid} for over {seconds} s; its start time is not recorded: if process {pid} is not running this cli, remove {lock}'
