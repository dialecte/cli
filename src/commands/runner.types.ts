import type { RelayAck } from '../factory/runner/relay/relay.types.ts'
import type { RunnerDeps } from '../factory/runner/station/station-run.types.ts'

/** What `--fallback` may say: the print form of the agent, or none. */
export type RunnerFallback = 'none' | 'print'

/** What `runRunner` reads: the words after `runner`, where it runs, the environment, the path it started from, the deps. */
export type RunRunnerParams = {
	argv: string[]
	cwd: string
	env: NodeJS.ProcessEnv
	/** The path the cli started from, as `gate` takes it; the started path when left out. */
	invokedPath?: string
	/** Every value a run needs from outside the factory; `defaultRunnerDeps` when left out. */
	deps?: RunnerDeps
}

/** A verb's words and what it is run with: its `--json`, where it runs, its deps. */
export type RunnerCall = {
	words: readonly string[]
	json: boolean
	/** What `--fallback` asked, read by `run` alone. */
	fallback: RunnerFallback
	cwd: string
	deps: RunnerDeps
}

/** What waiting for the acknowledgement of a frame gave: it, the relay closed first, or nothing in time. */
export type RunnerAckWait = RelayAck | 'closed' | 'silent'

/** The verbs that send one frame to a live run. */
export type RunnerFrameVerb = 'send' | 'cancel' | 'answer' | 'stop'
