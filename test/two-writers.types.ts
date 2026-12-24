/** One writer process: the script it runs (an ES module body, `process.argv[1]` its writer number) and its extra arguments. */
export type TwoWritersParams = {
	/** A folder the helper owns: the barrier and the ready files go in it. */
	folder: string
	/** The body of the writer, run after the barrier opens: `process.argv[1]` is `1` or `2`, the rest is `args`. */
	script: string
	args: readonly string[]
	/** Called between polls while the writers run (a third reader); what it throws fails the run. */
	observe?: () => void
}

export type WriterOutcome = { exit: number | null; stderr: string }

export type TwoWritersResult = {
	outcomes: WriterOutcome[]
	/** How many times `observe` ran. */
	observed: number
}

/**
 * One child that runs `hold` (take a lock, say), says it is ready, keeps what it holds for `holdMs`, then runs
 * `release` (write what a person writes, free the lock) and ends. `process.argv[1]` is `0`, then the folder, then
 * `args`, in the scripts.
 */
export type HeldChildParams = {
	/** A folder the helper owns: the ready file goes in it. */
	folder: string
	hold: string
	release: string
	holdMs: number
	args: readonly string[]
}

export type HeldChild = {
	/** Resolves once `hold` ran and the child holds it (or the child ended). */
	ready: Promise<void>
	/** Resolves when the child ended (killed past the bound). */
	exited: Promise<WriterOutcome>
}
