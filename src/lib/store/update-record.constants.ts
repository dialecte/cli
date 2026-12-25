/** How long `updateRecord` waits for the record lock before it refuses, naming the holder. */
export const RECORD_LOCK_WAIT_MS = 10_000

/** The name of the record lock inside a lock folder. */
export const RECORD_LOCK_FILE = 'record.lock'

/** The refusal when the record lock was not taken in time: the holder's pid and its start time. */
export const RECORD_LOCK_REFUSAL =
	'the record at {path} is locked by process {pid} (started {started}): wait for it or stop it, then run this again'

/** What the refusal names for a holder whose lock names no start time. */
export const RECORD_LOCK_UNKNOWN_START = 'at an unknown time'
