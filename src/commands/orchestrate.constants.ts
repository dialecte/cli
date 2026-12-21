/** The verbs of `orchestrate`, in the order their usage lines are printed. */
export const ORCHESTRATE_STATUS_VERB = 'status'
export const ORCHESTRATE_PERSON_LINES_VERB = 'person-lines'
export const ORCHESTRATE_VERBS = [ORCHESTRATE_STATUS_VERB, ORCHESTRATE_PERSON_LINES_VERB] as const

/** The value options and the flags each verb accepts; any other option is a usage error. */
export const ORCHESTRATE_VERB_ARGUMENTS = {
	status: { valueOptions: ['workspace'], flags: ['json'] },
	'person-lines': { valueOptions: ['queue'], flags: ['json'] },
} as const

/** The usage errors of `orchestrate`; `{verb}` is filled. */
export const ORCHESTRATE_USAGE_REASONS = {
	noVerb: 'a verb is required: status or person-lines',
	unknownVerb: 'unknown verb {verb}',
	queueRequired: '--queue is required',
} as const
