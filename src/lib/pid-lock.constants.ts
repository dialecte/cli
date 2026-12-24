/** The end of the name of a lock's text written beside it before it is linked or renamed into place. */
export const LOCK_WRITE_SUFFIX = '.writing'

/** The end of the name a stale lock is renamed to when a taker sets it aside. */
export const LOCK_ASIDE_SUFFIX = '.aside'

/** How long, in milliseconds, a taker pauses between two looks at a live holder's lock. */
export const PID_LOCK_POLL_MS = 25

/** A take of a lock this process holds already: `{lock}` the lock file's path. A hold never nests. */
export const PID_LOCK_NESTED = '{lock} is held by this process already: a hold never nests'

/** A recorded start time of this shape (all digits: another format's, a count of milliseconds) is never compared; any other text is. */
export const START_TIME_SHAPE = /^\d+$/

/** How long, in milliseconds, a start-time reader may run before it is given up on and its answer is none. */
export const START_TIME_READ_TIMEOUT_MS = 5000
