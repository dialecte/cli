import { readOrchestratorState } from '../lib/orchestrator/read-orchestrator-state.ts'
import { renderOrchestratorState } from '../lib/orchestrator/render-orchestrator-state.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'

import type {
	OrchestrateStatus,
	OrchestrateStatusDamage,
} from '../factory/json-schema/generated/orchestrate-status.schema.generated.ts'
import type { OrchestratorStateWorkspace } from '../factory/json-schema/generated/orchestrator-state.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type {
	OrchestratorPaths,
	ReadOrchestratorStateResult,
} from '../lib/orchestrator/orchestrator.types.ts'

/**
 * The read-only status of resolved workspace paths: `present` (exit 0, notes included), `missing` (exit 1, only
 * `state-missing`) or `damaged` (exit 1), decided on the damage codes alone. JSON prints the versioned status; text
 * prints the render of a parsed state, then a `damage: ` line per damage row and a `note: ` line per note, or without a
 * parsed state the status line (missing) or the damage lines.
 */
export function orchestrateStatus(params: {
	paths: OrchestratorPaths
	json: boolean
}): CommandResult {
	const reading = readOrchestratorState({ paths: params.paths })
	const rendered =
		reading.state === null
			? undefined
			: renderOrchestratorState({ state: reading.state, records: reading.records })
	const statusLine =
		rendered?.split('\n')[0] ??
		statusLineWithoutState({ code: reading.damage[0]?.code, key: params.paths.workspace.key })
	const status = statusDocumentOf({ reading, workspace: params.paths.workspace, statusLine })
	const { outcome } = status
	const exitCode = outcome === 'present' ? 0 : 1
	const answer = outcome === 'present' ? {} : { answer: true as const }
	if (params.json) return { exitCode, output: jsonOf(status, 2), ...answer }
	if (rendered === undefined) {
		const lines =
			outcome === 'missing' ? [statusLine] : reading.damage.map((damage) => damage.message)
		return { exitCode, output: textOf(lines), ...answer }
	}
	const lines = [
		...rendered.slice(0, -1).split('\n'),
		...reading.damage.map((damage) => `damage: ${damage.message}`),
		...reading.notes.map((note) => `note: ${note.message}`),
	]
	return { exitCode, output: textOf(lines), ...answer }
}

/**
 * The status document of one outcome, one branch of the status schema each: `present` when nothing is damaged (no
 * damage, the notes), `missing` when the only damage is a missing state.json (its one damage, no note: nothing was
 * rendered), `damaged` for any other damage, with the state when it was still parsed.
 */
function statusDocumentOf(params: {
	reading: ReadOrchestratorStateResult
	workspace: OrchestratorStateWorkspace
	statusLine: string
}): OrchestrateStatus {
	const { reading, workspace, statusLine } = params
	const { state, damage, notes } = reading
	const [first, ...others] = damage
	if (first === undefined && state !== null)
		return { schema: 1, workspace, outcome: 'present', state, statusLine, damage: [], notes }
	if (first !== undefined && others.length === 0 && first.code === 'state-missing')
		return {
			schema: 1,
			workspace,
			outcome: 'missing',
			state: null,
			statusLine,
			damage: [{ ...first, code: first.code }],
			notes: [],
		}
	return { schema: 1, workspace, outcome: 'damaged', state, statusLine, damage, notes }
}

/** The status line when no state was parsed, after the first damage code: missing, invalid, unreadable, another workspace. */
function statusLineWithoutState(params: {
	code: OrchestrateStatusDamage['code'] | undefined
	key: string
}): string {
	if (params.code === 'state-missing') return `no orchestrator state for ${params.key}`
	if (params.code === 'state-unreadable') return `unreadable orchestrator state for ${params.key}`
	if (params.code === 'workspace-mismatch')
		return `orchestrator state of another workspace for ${params.key}`
	return `invalid orchestrator state for ${params.key}`
}
