/** The writer a lock file names: its pid and that process's start time (an older lock, or an unreadable line: none). */
export type LockWriter = {
	pid: number | undefined
	started: string | undefined
}

/** What a take of a lock answers: taken, or held by a live writer past the deadline (its pid, its start time if named). */
export type PidLockTake = { taken: true } | { heldBy: LockHolder }

/** A live writer holding a lock: its pid, and its start time when the lock names one. */
export type LockHolder = { pid: number; started?: string }

/** What a lock's bytes name: a running writer, none yet (empty), or a writer gone. */
export type LockFound =
	| { state: 'running'; holder: LockHolder }
	| { state: 'empty' }
	| { state: 'gone' }
