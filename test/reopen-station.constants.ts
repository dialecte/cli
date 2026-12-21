/** The words and values of the reopen-at-a-station-start cases. */

/** The verb of every refusal `lot station` prints. */
export const STATION_VERB_TEXT = 'lot station'

/** The longest reason that is still fine, and one character more. */
export const OVERLONG_REASON_EXTRA = 1

/** A reason with a line break in it. */
export const BROKEN_REASON = 'the CI is red\non shard 2'

/** The run a raw open start of the running-edit case holds, and its time. */
export const OPEN_EDIT_RUN = 'run-open-test-writer'
export const OPEN_EDIT_AT = '2026-12-01T09:30:00.000Z'

/** The file ST-1 counts after a test-reviewer end: a new test file. */
export const NEW_TEST_FILE = 'src/b.test.ts'
export const NEW_TEST_TEXT = 'export {}\n'

/** The field word a start-only fault names, and the value an end wrongly gives. */
export const REOPEN_FIELD = 'reopen'
export const END_REOPEN_VALUE = 'x'

/** The pattern a placeholder a row leaves open stands for: any text. */
export const ANY_TEXT_PATTERN = '.+'

/** A commit head no landing holds: an approval recorded at it counts for no head of the lot. */
export const OTHER_HEAD = 'b'.repeat(40)
