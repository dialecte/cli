import type { Clock } from '../progress/clock.types.ts'

/**
 * Runs the build of the package at `root` with the arguments given, and answers its exit code, `null` when a signal
 * killed it.
 */
export type RunBuild = (params: { root: string; args: readonly string[] }) => Promise<number | null>

/** The package built, the arguments of the build, and what runs it: tsup, or a test's fake. */
export type BuildAndSwapParams = {
	root: string
	args: readonly string[]
	runBuild: RunBuild
	/** How long a swap waits for another one's lock before it is refused. */
	lockDeadlineMs?: number
	/** The clock a held file is waited for by; the system's by default. */
	clock?: Clock
}
