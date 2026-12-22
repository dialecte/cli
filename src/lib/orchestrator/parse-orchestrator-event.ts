import eventSchema from './orchestrator-event.schema.json' with { type: 'json' }
import { readOrchestratorRecord } from './orchestrator-record.ts'

import type { OrchestratorEvent } from '../../factory/json-schema/generated/orchestrator-event.schema.generated.ts'
import type { ParseOrchestratorEventParams } from './orchestrator.types.ts'

/**
 * The one check of an orchestrator log event, used by the log reader and by the append: the event of a JSON line, or
 * an `OrchestratorFault` carrying its code, the first broken field and the message (known fields in schema order,
 * then the unknown keys in code-unit order).
 */
export function parseOrchestratorEvent(params: ParseOrchestratorEventParams): OrchestratorEvent {
	return readOrchestratorRecord<OrchestratorEvent>({
		text: params.text,
		schema: eventSchema,
		schemas: { [eventSchema.$id]: eventSchema },
		root: 'event',
	})
}
