/** What a verb hands `underStationLock`: the lot's folder and the synchronous work to run while the lock is held. */
export type UnderStationLockParams<Value> = {
	lotFolder: string
	work: () => Value
}

/** What the work answered; the refusal line naming the holder; or the error of a lock file that cannot be made. */
export type StationLockRun<Value> = { value: Value } | { refused: string } | { failed: unknown }
