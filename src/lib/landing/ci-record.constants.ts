import type { CheckRead, ChecksState } from '../host/host.types.ts'
import type { CiRecordSource } from './ci-record.types.ts'

/** The file of a lot folder that keeps what the host's checks said, one line per read. */
export const CI_RECORD_FILE = 'ci.jsonl'

/** The schema of a line of the CI record. */
export const CI_RECORD_SCHEMA = 1

/** The keys of a line of the CI record, every one required: a line with another key is not read. */
export const CI_RECORD_KEYS = ['schema', 'at', 'by', 'number', 'head', 'state', 'checks'] as const

/** The keys of a line of the CI record that hold a string. */
export const CI_RECORD_STRING_KEYS = ['at', 'by', 'head', 'state'] as const

/** The verbs that write a line of the CI record. */
export const CI_RECORD_SOURCES: readonly CiRecordSource[] = ['review', 'approve']

/** The states a line of the CI record may hold: `none` is a read that found no check. */
export const CI_RECORD_STATES: readonly ChecksState[] = ['green', 'failing', 'pending', 'none']

/** The outcomes a check of a line may hold. */
export const CI_CHECK_OUTCOMES: readonly CheckRead['outcome'][] = ['passed', 'failing', 'pending']

/** The keys a check of a line must hold, each a string. */
export const CI_CHECK_REQUIRED_KEYS = ['name', 'outcome'] as const

/** The keys a check of a line may hold, each a string when present. */
export const CI_CHECK_OPTIONAL_KEYS = ['run', 'url'] as const

/**
 * The most bytes one line of the CI record may hold: a read names every check with its page, more than an event line
 * holds on a large workflow.
 */
export const CI_RECORD_LINE_LIMIT = 65_536

/** The line a verb prints when its read of the checks could not be appended (`{reason}`): the verb goes on. */
export const CI_RECORD_NOT_WRITTEN = 'ci.jsonl not written: {reason}'
