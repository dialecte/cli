/** The folders under the state home that hold the session locks. */
export const SESSION_LOCK_FOLDERS = ['dialecte', 'runner', 'sessions'] as const

export const SESSION_LOCK_SUFFIX = '.lock'

/** How many hexadecimal characters of the hash of row id and session id name a lock file. */
export const SESSION_LOCK_HASH_LENGTH = 16

/** Where the writer's pid sits in a lock's text: after the first line, the version, the row id and the session id. */
export const SESSION_LOCK_FIELDS = 4

/** How often a taker retries after setting a stale lock aside or finding the lock gone. */
export const SESSION_LOCK_TAKE_ATTEMPTS = 5

/** The infix of the name a stale lock is set aside under. */
export const SESSION_LOCK_ASIDE_INFIX = '.stale-'

/** What separates the lines of a lock's text, and the fields of its name's hash. */
export const SESSION_LOCK_LINE_SEPARATOR = '\n'
