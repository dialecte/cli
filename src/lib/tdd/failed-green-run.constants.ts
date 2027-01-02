/** A `tdd green` whose run failed as a whole: the reasons of its refusals and the line that counts them. */

export const FAILED_GREEN_RUN_REASON = 'its green run failed as a whole'

/** After a signal: only the cases a report shows failed are refused. */
export const STOPPED_GREEN_RUN_REASON = 'it failed in a green run that was stopped'

export const FAILED_GREEN_RUN_LINE =
	'refused  {count} closed case(s) recorded as refused: this run failed; once it is fixed, run dialecte tdd green again'

export const STOPPED_GREEN_RUN_LINE =
	'refused  {count} closed case(s) recorded as refused: they failed before this run was stopped; run dialecte tdd green again'
