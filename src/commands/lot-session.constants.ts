/** The flags `lot session` takes, without the dashes. */
export const LOT_SESSION_FLAGS: readonly string[] = ['json']

/** The options of `lot session` that take a value. */
export const LOT_SESSION_VALUE_OPTIONS: readonly string[] = ['host']

/** The one sub-verb `lot session` takes. */
export const LOT_SESSION_SUB_VERB = 'start'

/** The kind of the event a session start writes. */
export const SESSION_STARTED_KIND = 'lot.session-started'

/** The verb named in a write failure. */
export const LOT_SESSION_VERB = 'lot session start'

/** Why `lot session` is a usage error. */
export const LOT_SESSION_USAGE_REASONS = {
	takes: 'lot session takes <id> start',
} as const

/** The refusals of `lot session start`: `{name}` the lot, `{state}`, `{host}`, `{agents}`, `{station}`, `{run}`, `{at}`, `{worktree}`, `{command}`. */
export const LOT_SESSION_REFUSALS = {
	closed: 'lot {name} is {state}: no session to start',
	host: 'unknown host {host}: one of {agents}',
	open: "the {station} station of {name} is open (run {run}, started {at}): a session starts between stations: end it first, from the lot's worktree {worktree}: {command}",
} as const

/** The lines `lot session start` prints. */
export const LOT_SESSION_LINES = {
	started:
		'{name} session started {at} (host {hosts}) · budget {steps} steps / {rounds} review rounds',
	already: 'session already started {at}, nothing since: nothing written',
	hostSeparator: ', ',
	hostUnknown: 'unknown',
} as const
