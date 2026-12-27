/** The folders, from the package root, guard files are looked for in. */
export const GUARD_TEST_FOLDERS = ['src', 'test'] as const

/** The name of a test file. */
export const GUARD_TEST_FILE_PATTERN = /\.test\.[cm]?[jt]sx?$/

/** The folder never walked into. */
export const GUARD_SKIPPED_FOLDER = 'node_modules'

/** The head of a file: every comment before its first code, blank lines between them allowed. */
export const HEAD_COMMENTS_PATTERN = /^(?:\s+|\/\/.*|\/\*[\s\S]*?\*\/)*/

/** The tag, a whole line of a head comment: a line comment, or a line of a block comment. */
export const GUARD_TAG_PATTERN = /^(?:\/\/| \*) @guard\r?$/m

/** Both reporters: vitest's own output, and the JSON report the failed files are read from. */
export const GUARD_REPORTER_ARGUMENTS = ['--reporter=default', '--reporter=json'] as const

/** The status of a failed file in vitest's JSON report. */
export const GUARD_FAILED_STATUS = 'failed'

/** The temporary folder of one run's JSON report. */
export const GUARD_REPORT_FOLDER_PREFIX = 'dialecte-guard-tests-'
export const GUARD_REPORT_FILE_NAME = 'report.json'

/** The largest output kept from vitest, in bytes. */
export const GUARD_OUTPUT_MAX_BYTES = 1e8

/** A run that found no guard file: it fails, so a step cannot pass by running nothing. */
export const NO_GUARD_FILE_LINE =
	'guard tests: no test file under src/ or test/ is tagged `@guard` in its head comment'

/** One failed guard file: `{file}`. */
export const GUARD_RED_LINE = 'guard red: {file}'

/** A failed vitest whose report names no failed file (none written, killed, an error outside a file). */
export const NO_FAILED_FILE_LINE = 'guard tests: vitest failed and its report names no failed file'
