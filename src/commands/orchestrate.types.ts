import type {
	OrchestratorState,
	OrchestratorStateLane,
} from '../factory/json-schema/generated/orchestrator-state.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { MachineSeams } from '../lib/heavy/machine-load.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { OrchestratorPaths } from '../lib/orchestrator/orchestrator.types.ts'
import type { ORCHESTRATE_VERBS } from './orchestrate.constants.ts'

export type OrchestrateVerb = (typeof ORCHESTRATE_VERBS)[number]

/** Arguments of the orchestrate command, independent of process output and exit. */
export type RunOrchestrateParams = {
	cwd: string
	argv: readonly string[]
	environment: Record<string, string | undefined>
	/** The home folder the state home falls back to; the command's edge passes the real one. */
	home: string
	/** The host `gather` reads; the repository's own vendor when absent. */
	host?: HostAdapter
	/** The time a write or a turn's document is dated with; the clock's when absent. */
	now?: Date
	/** The seam `turn-input` reads the machine's load through, so a test sets it; the machine's own when absent. */
	machine?: MachineSeams
	/** How long a writer waits for the state lock; the record lock's wait when absent. */
	lockWaitMs?: number
}

/** The options a verb accepts: with one value, without any, and those that may be given several times. */
export type OrchestrateVerbArguments = {
	valueOptions: readonly string[]
	flags: readonly string[]
	repeatable?: readonly string[]
	/** How many words that are no option it takes; none when absent. */
	words?: number
}

/** What every verb answering lanes is given. */
export type OrchestrateLanesParams = {
	paths: OrchestratorPaths
	cwd: string
	json: boolean
}

/** What a writing verb is given besides. */
export type OrchestrateWriterParams = OrchestrateLanesParams & {
	now?: Date
	lockWaitMs?: number
}

export type OrchestrateInitParams = OrchestrateWriterParams & {
	/** The `--repo` values; the workspace's checkouts when absent. */
	repos: readonly string[] | undefined
}

export type OrchestrateLaneParams = OrchestrateWriterParams & {
	name: string
	repos: readonly string[]
}

export type OrchestrateTakeoverParams = OrchestrateWriterParams & {
	session: string
	lane: string | undefined
}

export type OrchestrateCurrentParams = OrchestrateLanesParams & {
	lane: string | undefined
}

export type StateRewrittenParams = OrchestrateWriterParams & {
	/** The lanes to write and the one the verb answers, or why the state is refused. */
	change: (
		state: OrchestratorState,
	) =>
		| { lanes: readonly OrchestratorStateLane[]; lane: OrchestratorStateLane }
		| { refusal: CommandResult }
}

/** The words of a verb that reads the state, its required ones present. */
export type OrchestrateStateRequest =
	| { verb: 'status' }
	| { verb: 'init'; repos: readonly string[] | undefined }
	| { verb: 'lane'; name: string; repos: readonly string[] }
	| { verb: 'takeover'; session: string; lane: string | undefined }
	| { verb: 'current'; lane: string | undefined }
