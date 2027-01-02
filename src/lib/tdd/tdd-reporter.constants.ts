/** The vitest reporter's texts and bounds (`tdd-reporter.ts`): bundled into its entry, so it stays free of imports. */

/** Why a run refuses a vitest whose title cut the cli cannot turn off: `{version}` filled in. */
export const TITLE_CUT_UNKNOWN =
	'this vitest ({version}) cuts case titles by a rule the cli does not read: case ids cannot be recorded whole'

/** The most characters of an error message a report keeps; the rest is counted. */
export const REPORTED_MESSAGE_LIMIT = 4000

/** Stands for a thrown value's field that cannot be written as text. */
export const UNPRINTABLE_VALUE = '(a value that cannot be printed)'

/** The collection modes by which vitest itself skips a case. */
export const VITEST_SKIPPED_MODES: readonly string[] = ['skip', 'todo']
