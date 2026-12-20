/** A process of the agent's tree with the start time it had when first seen: a pid alone can be reused. */
export type RecordedProcess = { pid: number; started: string; command: string }

export type ProcessRecord = {
	/** Samples the tree and records each new pid with its start time; nothing once the agent exited. */
	sample(): void
	/** Every recorded process, the first reading of each. */
	recorded(): readonly RecordedProcess[]
	/** The recorded processes still alive with their recorded start time now. */
	alive(): readonly RecordedProcess[]
}

export type ProcessRecordParams = {
	/** The agent's pid; undefined when it did not spawn. */
	rootPid: number | undefined
	/** The agent has exited: its pid, and so its tree, is not ours to walk any more. */
	hasExited(): boolean
	/** A pid's start time as one reading; undefined when it cannot be read. */
	startTimeOf(pid: number): string | undefined
}
