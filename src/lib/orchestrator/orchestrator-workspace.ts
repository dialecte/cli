import type {
	OrchestratorState,
	OrchestratorStateWorkspace,
} from '../../factory/json-schema/generated/orchestrator-state.schema.generated.ts'

/** Why a state belongs to another workspace than the selected one (its root, then its key); undefined when it does not. */
export function orchestratorWorkspaceMismatch(params: {
	state: OrchestratorState
	selected: OrchestratorStateWorkspace
}): string | undefined {
	if (params.state.workspace.root !== params.selected.root)
		return `state.workspace.root must equal selected workspace root ${params.selected.root}`
	if (params.state.workspace.key !== params.selected.key)
		return `state.workspace.key must equal selected workspace key ${params.selected.key}`
	return undefined
}
