import { TEMPORARY_INFIX } from '../lib/store/store.constants.ts'

/** The options `lot start` takes followed by a value, and its flags, without the dashes. */
export const START_VALUE_OPTIONS: readonly string[] = [
	'effort',
	'simulate',
	'by',
	'reason',
	'on',
	'keep',
	'from',
]
export const START_FLAGS: readonly string[] = ['dry-run', 'json', 'overlap-ok']

/** Why `lot start` is a usage error: `{extra}` the words beyond the brief, `{effort}` and `{efforts}` the flag's. */
export const START_USAGE_REASONS = {
	noBrief: 'lot start takes one brief: none given',
	extra: 'lot start takes one brief, not also {extra}',
	effort: '--effort {effort} is not one of {efforts}',
	goAheadHalf: '--by and --reason go together: {option} alone',
	goAheadLine: '{option} takes one non-empty line',
	overlapOk: '--overlap-ok takes --by <who> and --reason <text>: who accepts the overlap and why',
	asked: 'no effort among {efforts} after {attempts} answers',
} as const

/**
 * The keep of a start (KEEP 3.4): how its refusal names the flag and the brief field, its refusals (given twice, not
 * one line, over the limit), the dry run's line and the started line.
 */
export const START_KEEP_TEXTS = {
	flagLabel: '--keep',
	briefLabel: 'keep',
	twice: "lot start: keep given twice: the brief's keep and --keep",
	notOneLine: 'lot start: --keep takes one non-empty line: nothing written',
	overLimit:
		'lot start: --keep holds {length} characters, over the limit of {limit}: nothing written',
	dryRun: 'keep: {reason}',
	started: 'kept: {reason}',
} as const

/** The line a start prints per accepted overlap: `{overlap}` its text. */
export const START_OVERLAP_LINE = '! {overlap}'

/**
 * The lines a start prints per overlap the forecast cleared (33CO 4.2): the shared entries, or that the person's
 * `--overlap-ok` was not needed for it (it is recorded all the same).
 */
export const START_SHARES_LINE = 'shares {met} with {lot} (forecast clean)'
export const START_OVERLAP_NOT_NEEDED_LINE = '--overlap-ok not needed: the forecast cleared {lot}'

/** The refusal of accepted overlaps whose records do not fit one append: `{message}` names the file and the size. */
export const START_OVERLAPS_OVER_LIMIT = 'lot start: {message}: nothing written'

/** The verb the forbidden-word refusal of `--by` and `--reason` names. */
export const START_VERB = 'start'

/** The branch the lot will land on, as its record holds it. */
export const START_LANDS_ON_LINE = 'lands on: {branch}'

/** The line of a start: the effort, where it came from, the risk class and its first reason. */
export const START_EFFORT_LINE = 'effort {effort} ({source}) · risk class {class}: {detail}'

/** The detail of a class derived with no reason: no scope entry reaches a declared glob. */
export const NO_DECLARED_PATH = 'no declared path'

/** The refusal of an effort below the scope's class without `--by` and `--reason` (D13). */
export const START_BELOW_REFUSAL =
	'lot start: effort {effort} is below risk class {class} ({detail}): add --by <who> --reason <text>'

/** The question `lot start` asks on a terminal (D13), and how many answers out of the efforts it reads at most. */
export const START_EFFORT_PROMPT = 'effort for risk class {class} [{effort}]: '
export const START_EFFORT_ATTEMPTS = 3

/** The refusal of a question whose input closed before an answer (D22). */
export const START_NO_ANSWER = 'lot start: no answer to the effort question'

/** The schema of `identity.json`. */
export const IDENTITY_SCHEMA = 1

/** Who publishes the transitions of `lot start`, and the reasons of its own. */
export const ENGINE = 'engine'
export const START_REASON = 'lot started'
export const OVERLAP_REASON = 'overlap with {lot}, started at the same time'
export const BRANCH_MADE_SUFFIX = '; the branch {branch} was made: a retry meets branch-exists'

/** The note of a link that could not be made once the worktree exists (the lot goes on). */
export const LINK_REFUSED_NOTE =
	'the link {link} to the lot folder could not be made: {reason}; open the lot by its id'

/**
 * The final name the hard-link probe's files are temporaries of, and its two files below the store folder
 * (`<final name>.tmp-<pid>-<n>`: never a record; a dead pid's are swept as any temporary of that name).
 */
export const PROBE_NAME = '.link-probe'
export const PROBE_SOURCE = `${PROBE_NAME}${TEMPORARY_INFIX}{pid}-1`
export const PROBE_TARGET = `${PROBE_NAME}${TEMPORARY_INFIX}{pid}-2`

/** The refusal of a start on a disk under the floor, the settled lots swept; `{...}` filled. */
export const START_DISK_REFUSAL =
	'lot start: only {free} GB free on {path} (floor {floor} GB), after sweeping {n} settled lots; free space (dialecte worktree prune lists every worktree with its proof) and start again'

/** The same refusal as a dry run words it: it sweeps nothing; `{...}` filled. */
export const START_DISK_REFUSAL_DRY_RUN =
	'lot start: only {free} GB free on {path} (floor {floor} GB), before the sweep; the real start sweeps first; free space (dialecte worktree prune lists every worktree with its proof) and start again'

/** The line of a start whose disk cannot be read: it goes on; `{path}` the folder. */
export const START_DISK_UNKNOWN = 'free disk unknown ({path})'
