// Generated from orchestrate-status.schema.json by npm run schema:generate. Do not edit.

import type {
	OrchestratorState,
	OrchestratorStateWorkspace,
} from './orchestrator-state.schema.generated.ts'

/**
 * Dialecte orchestrator status
 *
 * The versioned document of `orchestrate status --json`: one branch per outcome.
 */
export type OrchestrateStatus =
	| {
			schema: OrchestrateStatusVersion
			workspace: OrchestratorStateWorkspace
			outcome: 'present'
			state: OrchestratorState
			statusLine: string
			damage: readonly []
			notes: readonly OrchestrateStatusNote[]
	  }
	| {
			schema: OrchestrateStatusVersion
			workspace: OrchestratorStateWorkspace
			outcome: 'missing'
			state: null
			statusLine: string
			damage: readonly (OrchestrateStatusDamage & { code: 'state-missing' })[]
			notes: readonly []
	  }
	| {
			schema: OrchestrateStatusVersion
			workspace: OrchestratorStateWorkspace
			outcome: 'damaged'
			state: null | OrchestratorState
			statusLine: string
			damage: readonly OrchestrateStatusDamage[]
			notes: readonly OrchestrateStatusNote[]
	  }

/** What makes a reading of the orchestrator folder damaged. */
export type OrchestrateStatusDamage = {
	source: 'state' | 'log'
	/** `state-missing`: no state.json; `state-invalid`: state.json does not parse; `state-unreadable`: state.json cannot be read; `workspace-mismatch`: the state is another workspace's; `log-damaged`: log lines that are not a valid event; `log-unreadable`: the log cannot be read. */
	code:
		| 'state-missing'
		| 'state-invalid'
		| 'state-unreadable'
		| 'workspace-mismatch'
		| 'log-damaged'
		| 'log-unreadable'
	message: string
}

/** What a reading notes without being damaged: the render is only a view of state.json, a skipped line is sealed. */
export type OrchestrateStatusNote = {
	source: 'render' | 'log'
	/** `render-missing`, `render-stale`, `render-unreadable`: the render STATE.md is absent, behind state.json, or cannot be read; `log-skipped`: complete log lines that are not JSON were skipped. */
	code: 'render-missing' | 'render-stale' | 'render-unreadable' | 'log-skipped'
	message: string
}

/** The status document's schema version. */
export type OrchestrateStatusVersion = 1
