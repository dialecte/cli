/** The refusal of a base run killed at its bound: `{bound}` the bound, as a duration. */
export const BASE_RUN_TIMED_OUT =
	'a case of this run did not end within {bound} on the base: bound the test itself (an assertion with a limit), then run tdd red again'

/** The folder of the base run's own temporary files, in the throwaway folder: a run killed at its bound leaves them there. */
export const BASE_RUN_TEMPORARY_FOLDER = 'tmp'
