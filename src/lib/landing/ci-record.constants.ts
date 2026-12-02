/** The file of a lot folder that keeps what the host's checks said, one line per read. */
export const CI_RECORD_FILE = 'ci.jsonl'

/** The schema of a line of the CI record. */
export const CI_RECORD_SCHEMA = 1

/**
 * The most bytes one line of the CI record may hold: a read names every check with its page, more than an event line
 * holds on a large workflow.
 */
export const CI_RECORD_LINE_LIMIT = 65_536

/** The line a verb prints when its read of the checks could not be appended (`{reason}`): the verb goes on. */
export const CI_RECORD_NOT_WRITTEN = 'ci.jsonl not written: {reason}'
