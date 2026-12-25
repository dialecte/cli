/** What a verb hands `takeRunLock`: the folder that holds the lot's `run.lock` and the name the refusal prints for it. */
export type TakeRunLockParams = {
	lockFolder: string
	name: string
}

/** A run lock this process holds: the folder it is in, and `release` frees it. */
export type HeldRunLock = { taken: true; release: () => void; lockFolder: string }

/** The lock taken, or the refusal line naming the holder. */
export type RunLockTake = HeldRunLock | { refused: string }

/** What a verb hands `takeWorktreeRunLock`: the worktree it runs in, and whether it prints JSON. */
export type TakeWorktreeRunLockParams = {
	worktree: string
	json: boolean
}
