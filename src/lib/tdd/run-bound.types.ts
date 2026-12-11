import type { Clock } from '../progress/clock.types.ts'

/** What a run's bound needs: the clock its timer runs on, the bound (none: nothing is armed), and how to stop the run's group. */
export type RunBoundParams = {
	clock: Clock
	/** The hard bound in milliseconds. Default: none. */
	timeoutMs?: number
	/** Stops the process group whose leader is `pid`. */
	kill: (pid: number) => void
}

/**
 * The hard bound of one runner process: armed at its start, told when its leader exited, and asked at the end whether
 * the run ran out of time.
 */
export type RunBound = {
	/** Starts the timer for the process group led by `pid`. */
	arm: (pid: number) => void
	/** The leader exited: a timeout after this stops the group but is not the run's. */
	exited: () => void
	/** The bound ran out while the leader was still running. */
	timedOut: () => boolean
	/** Clears the timer; an `exited` after it changes nothing. */
	disarm: () => void
}
