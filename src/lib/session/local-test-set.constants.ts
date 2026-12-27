/** The line `lot status` and `lot prime` print the local test set on. */
export const LOCAL_TESTS_LINE = 'local tests: {tests}'

/**
 * The local test set by the plan of a whole `tdd green`'s hook parts; `{steps}` their names, `{ci}` the words of
 * `LOCAL_TEST_SET_CI_WORDS`.
 */
export const LOCAL_TEST_SET_TEXTS = {
	parts: 'dialecte tdd red, then a whole dialecte tdd green (it first runs {steps}). {ci}',
	none: "dialecte tdd red, then a whole dialecte tdd green; tdd green runs no hook step here, so run dialecte rules on the touched files; a commit's gate --hook may run the full gate's steps. {ci}",
	refused:
		'dialecte tdd red, then a whole dialecte tdd green (it refuses until the gate config is repaired). {ci}',
} as const

/** What is CI's and not run on the machine, unless the lot's walk or a refusal asks for it. */
export const LOCAL_TEST_SET_CI_WORDS =
	"The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one"

export const LOCAL_TEST_SET_STEP_SEPARATOR = ', '
