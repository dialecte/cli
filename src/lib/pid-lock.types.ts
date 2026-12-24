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

/** What the lock's writer is: a process still running it, none holding its pid (or another, since), or one holding the pid that cannot be told apart. */
export type WriterState = 'running' | 'gone' | 'unconfirmed'

/** The reads a judgement of a writer takes, each replaceable (a test's seam): is the pid alive, when it started, and can start times be read at all. */
export type PidCheck = {
	isAlive?: (pid: number) => boolean
	startTimeOf?: (pid: number) => string | undefined
	startTimesReadable?: () => boolean
}

/** What putting a caught lock back answers: back in place, or another lock is in place already. */
export type LockPutBack = 'back' | 'occupied'
