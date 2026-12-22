/** The flags `lot renew` takes, without the dashes. */
export const LOT_RENEW_FLAGS: readonly string[] = ['json', 'force']

/** The options of `lot renew` that take a value. */
export const LOT_RENEW_VALUE_OPTIONS: readonly string[] = ['reason']

/** The kind of the event a renewal writes. */
export const RENEW_DUE_KIND = 'lot.renew-due'

/** The verb named in a write failure. */
export const LOT_RENEW_VERB = 'lot renew'

/** The reason a renewal records when the budget made it due and none was given. */
export const RENEW_BUDGET_REASON = 'budget'

/** The longest `--reason` a renewal takes, in characters. */
export const RENEW_REASON_LIMIT = 200

/** Why `lot renew` is a usage error: `{extra}` the words beyond the id. */
export const LOT_RENEW_USAGE_REASONS = {
	noId: 'lot renew takes one id: none given',
	extra: 'lot renew takes one id, not also {extra}',
} as const

/**
 * The refusals of `lot renew`: `{name}`, `{state}`, `{steps}`, `{rounds}`, `{stepBudget}`, `{roundBudget}`,
 * `{station}`, `{run}`, `{at}`, `{command}`, `{by}`, `{recorded}`, `{current}`, `{uncommitted}`, `{why}`.
 */
export const LOT_RENEW_REFUSALS = {
	closed: 'lot {name} is {state}: nothing to renew',
	below:
		'session at {steps} step(s), {rounds} review round(s), below the budget ({stepBudget} / {roundBudget}): renew early with --reason <why>',
	reason: '--reason takes one line of at most 200 characters',
	open: 'the {station} station of {name} is open (run {run}, started {at}): end it first: {command}, or --force',
	changed:
		'worktree changed since {by} handed it over at {at} (handed over {recorded}, now {current}): end the step first, or --force',
	unrecorded:
		'worktree has {uncommitted} uncommitted path(s) and no station handed it over: end the step first, or --force',
	unreadable: 'worktree {why}: its state is not known, or --force',
} as const

/** The lines `lot renew` prints. */
export const LOT_RENEW_LINES = {
	renewed: '{name} renew due ({reason}) · {steps} step(s), {rounds} review round(s)',
	already: 'renew already recorded {at} ({reason}): nothing written',
	check: 'check',
	hashLength: 12,
} as const
