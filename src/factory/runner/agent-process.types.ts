import type { ExitFact, PinnedAgent } from './runner.types.ts'
import type { Readable, Writable } from 'node:stream'

/** A spawned agent: its pipes, its exit, and how to bring its tree down. */
export type AgentProcess = {
	pid: number | undefined
	input: Readable
	output: Writable
	exited: Promise<ExitFact>
	/** The child has exited (its pid may be reused from now on). */
	hasExited(): boolean
	/** Signals the group and these pids while the child runs (after its exit only when pids are given, proven ours), waits for them to be gone, then for the exit fact. */
	stopTree(params: { pids: readonly number[] }): Promise<ExitFact>
}

export type SpawnAgentParams = { agent: PinnedAgent; cwd: string }
