/** The prefix of the entries of a git folder that are records: git's own entries never start with it. */
export const RECORD_PREFIX = 'dialecte-'

/** The line of a run whose two readings are the same. */
export const RECORDS_UNCHANGED_LINE = 'checkout records: compared, none changed'

/** The start of the line naming the records a run made, rewrote or removed. */
export const RECORDS_CHANGED_PREFIX = 'checkout records: changed '

/** The start of the line of a reading that failed: nothing was compared. */
export const RECORDS_NOT_COMPARED_PREFIX = 'checkout records: not compared: '
