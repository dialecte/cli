/** The values `verdictFrom` may take: whose turn gave the verdict. */
export const VERDICT_ORIGINS: readonly string[] = ['station', 'outside']

/** The values `tokenExactness` may take: the report's own words for a total it knows. */
export const TOKEN_EXACTNESS_WORDS: readonly string[] = ['exact', 'atLeast']

/** The counts `outside` holds, all of them and no other. */
export const OUTSIDE_COUNT_NAMES = ['prompts', 'answers', 'cancels'] as const

/** The faults of an attested station call; `{field}` names a field of the attestation, `{limit}` the word limit. */
export const RUNNER_ATTESTATION_FAULTS = {
	notObject: 'runner: an attestation object of session and agent',
	notText: 'runner {field}: a non-empty text of at most {limit} characters',
	origin: 'runner verdictFrom {value}: {origins}',
	originAtStart: 'runner verdictFrom: not at a start',
	originRequired: 'runner verdictFrom: required at an end of an own word ({origins})',
	originRefused:
		'runner verdictFrom: not at an end of a failed or limit run, nor at an end with --exit alone',
	outsideShape: 'runner outside: whole numbers of prompts, answers and cancels, 0 or more',
	tokenExactness: 'runner tokenExactness {value}: {words}',
	observedAtStart: 'runner {field}: not at a start',
	startTimeUnreadable: 'runner: the start time of this process cannot be read',
	sessionRequired: 'runner: --session {session} is required',
	sessionDiffers: 'runner: --session {given} differs from the attested session {session}',
	startNotAttested: 'runner: the start of run {run} carries no runner attestation',
	startOtherSession: 'runner: the start of run {run} is of session {started}, not {session}',
	startOtherProcess: 'runner: the start of run {run} was written by another process',
} as const
