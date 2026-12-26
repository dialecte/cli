import type {
	OrchestrateStatusDamage,
	OrchestrateStatusNote,
} from '../../factory/json-schema/generated/orchestrate-status.schema.generated.ts'
import type { OrchestratorEvent } from '../../factory/json-schema/generated/orchestrator-event.schema.generated.ts'
import type {
	OrchestratorState,
	OrchestratorStateLane,
	OrchestratorStateSession,
	OrchestratorStateWorkspace,
} from '../../factory/json-schema/generated/orchestrator-state.schema.generated.ts'
import type { StateFolderLocation } from '../store/store.types.ts'

export type ParseOrchestratorStateParams = { text: string }

export type ParseOrchestratorEventParams = { text: string }

export type WriteOrchestratorStateParams = {
	paths: OrchestratorPaths
	state: OrchestratorState
	/** Called after the state temporary file is complete, before either final file is replaced. */
	afterStateTemporaryWritten?: (temporary: string) => void
}

export type SelectOrchestratorWorkspaceParams = { cwd: string; home: string }

export type InitialOrchestratorStateParams = {
	workspace: OrchestratorStateWorkspace
	repositories: readonly string[]
	now: Date
}

export type LaneSetParams = {
	lanes: readonly OrchestratorStateLane[]
	name: string
	repos: readonly string[]
}

export type SessionAppendedParams = {
	lanes: readonly OrchestratorStateLane[]
	found: OrchestratorStateLane
	session: OrchestratorStateSession
}

export type CandidateLanesParams = {
	lanes: readonly OrchestratorStateLane[]
	/** The lane the caller named. */
	name: string | undefined
	/** The repository the caller is in, as a path from the workspace. */
	repository: string | undefined
}

export type UnderStateLockParams<Value> = {
	paths: OrchestratorPaths
	waitMs: number
	run: () => Value
}

/** What `run` answered, or the process still holding the lock. */
export type UnderStateLockResult<Value> = { value: Value } | { heldBy: number }

export type ReadOrchestratorLogParams = { path: string }

export type ReadOrchestratorLogResult = {
	records: readonly OrchestratorEvent[]
	/** JSON lines that are not a valid event, and a last line without its newline. */
	damaged: number
	/** Complete lines that are not JSON (the sealed remains of a torn append, or an empty line). */
	skipped: number
}

export type AppendOrchestratorEventParams = {
	paths: OrchestratorPaths
	event: OrchestratorEvent
}

/** The faults of the orchestrator parsers: the JSON, the schema version, a missing, unknown or invalid field. */
export type OrchestratorParserFaultCode =
	| 'not-json'
	| 'unknown-schema'
	| 'missing-field'
	| 'unknown-field'
	| 'invalid-value'

/** Every code an `OrchestratorFault` carries: the parsers', then the append's refusals. */
export type OrchestratorFaultCode =
	| OrchestratorParserFaultCode
	| 'state-missing'
	| 'state-unreadable'
	| 'state-invalid'
	| 'workspace-mismatch'
	| 'event-invalid'
	| 'event-id-conflict'

export type OrchestratorFaultParams = {
	code: OrchestratorFaultCode
	/** The first broken field, as a path (`workspace.root`, `lanes[0].mode`); none when no field is to blame. */
	field?: string
	message: string
}

export type ReadOrchestratorStateParams = { paths: OrchestratorPaths }

export type ReadOrchestratorStateResult = {
	state: OrchestratorState | null
	damage: readonly OrchestrateStatusDamage[]
	/** Empty when `state` is null: nothing was rendered against. */
	notes: readonly OrchestrateStatusNote[]
	records: readonly OrchestratorEvent[]
}

export type RenderOrchestratorStateParams = {
	state: OrchestratorState
	records: readonly OrchestratorEvent[]
}

/** The selected workspace and where the state home is; `home` is required, the command's edge passes the real one. */
export type OrchestratorPathsParams = Omit<StateFolderLocation, 'home'> & {
	workspace: string
	home: string
}

export type OrchestratorPaths = {
	workspace: OrchestratorStateWorkspace
	folder: string
	state: string
	render: string
	log: string
}
