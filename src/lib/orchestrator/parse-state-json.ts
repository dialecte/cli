import { OrchestratorFault } from './orchestrator-fault.ts'
import { readOrchestratorRecord } from './orchestrator-record.ts'
import stateSchema from './orchestrator-state.schema.json' with { type: 'json' }

import type { OrchestratorState } from '../../factory/json-schema/generated/orchestrator-state.schema.generated.ts'
import type { ParseOrchestratorStateParams } from './orchestrator.types.ts'

/**
 * The state of a `state.json` text, or a `state-invalid` fault keeping the record reader's field and its message
 * after `state.json: `: the one refusal of a state the reader, the append and the writer cannot parse.
 */
export function parseStateJson(params: ParseOrchestratorStateParams): OrchestratorState {
	try {
		return readOrchestratorRecord<OrchestratorState>({
			text: params.text,
			schema: stateSchema,
			schemas: { [stateSchema.$id]: stateSchema },
			root: 'state',
		})
	} catch (error) {
		if (!(error instanceof OrchestratorFault)) throw error
		throw new OrchestratorFault({
			code: 'state-invalid',
			field: error.field,
			message: `state.json: ${error.message}`,
		})
	}
}
