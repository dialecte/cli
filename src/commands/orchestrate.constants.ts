/** The verbs of `orchestrate`, in the order their usage lines are printed. */
export const ORCHESTRATE_STATUS_VERB = 'status'
export const ORCHESTRATE_PERSON_LINES_VERB = 'person-lines'
export const ORCHESTRATE_GATHER_VERB = 'gather'
export const ORCHESTRATE_VERBS = [
	ORCHESTRATE_STATUS_VERB,
	ORCHESTRATE_PERSON_LINES_VERB,
	ORCHESTRATE_GATHER_VERB,
] as const

/** The value options and the flags each verb accepts; any other option is a usage error. */
export const ORCHESTRATE_VERB_ARGUMENTS = {
	status: { valueOptions: ['workspace'], flags: ['json'] },
	'person-lines': { valueOptions: ['queue'], flags: ['json'] },
	gather: { valueOptions: ['repository'], flags: ['json'] },
} as const

/** The usage errors of `orchestrate`; `{verb}` is filled. */
export const ORCHESTRATE_USAGE_REASONS = {
	noVerb: 'a verb is required: status, person-lines or gather',
	unknownVerb: 'unknown verb {verb}',
	queueRequired: '--queue is required',
	notADirectory: '{path} is not a directory',
} as const

/** The length a head commit is printed at. */
export const SHORT_HEAD_LENGTH = 7

/** The words of `gather`'s lines; `{changeRequestNouns}`, `{names}` and `{state}` are filled. */
export const ORCHESTRATE_GATHER_TEXTS = {
	noneOpen: 'no open {changeRequestNouns}',
	draft: 'draft',
	queued: 'queued',
	separator: ' · ',
	failing: 'checks failing: {names}',
	pending: 'checks pending: {names}',
	checks: 'checks {state}',
} as const
