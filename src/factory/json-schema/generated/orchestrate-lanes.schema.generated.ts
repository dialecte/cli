// Generated from orchestrate-lanes.schema.json by npm run schema:generate. Do not edit.

import type {
	OrchestratorStateSession,
	OrchestratorStateWorkspace,
} from './orchestrator-state.schema.generated.ts'

/**
 * Dialecte orchestrator lanes
 *
 * The versioned document of the `orchestrate` verbs that answer lanes and who holds them.
 */
export type OrchestrateLanes = {
	schema: OrchestrateLanesVersion
	workspace: OrchestratorStateWorkspace
	/** Whether the state changed. */
	written: boolean
	lanes: readonly OrchestrateLanesLane[]
}

/** One lane, its repositories and the session holding it. */
export type OrchestrateLanesLane = {
	name: string
	repos: readonly string[]
	/** The last session of the lane; null when nobody took it over. */
	session: null | OrchestratorStateSession
}

/** The lanes document's schema version. */
export type OrchestrateLanesVersion = 1
