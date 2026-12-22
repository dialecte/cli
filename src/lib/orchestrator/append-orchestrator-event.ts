import { EVENT_LINE_LIMIT } from '../events/events.constants.ts'
import { appendLine } from '../events/write-event.ts'
import { replaceWhole } from '../store/publish.ts'
import { loadOrchestratorState } from './load-orchestrator-state.ts'
import { OrchestratorFault } from './orchestrator-fault.ts'
import { parseOrchestratorEvent } from './parse-orchestrator-event.ts'
import { readOrchestratorLog } from './read-orchestrator-log.ts'
import { renderOrchestratorState } from './render-orchestrator-state.ts'

import type { OrchestratorEvent } from '../../factory/json-schema/generated/orchestrator-event.schema.generated.ts'
import type { AppendOrchestratorEventParams } from './orchestrator.types.ts'

/**
 * Appends one event to `log.jsonl` in one bounded write, then replaces `STATE.md` with the render of `state.json` on
 * disk and the new tail. Refuses, writing nothing, in this order: a missing, unreadable or invalid `state.json`, a
 * state of another workspace, an event the one event check refuses (`event-invalid`), a log that cannot be read (the
 * reader's own error), an id already in the log with other content (`event-id-conflict`), a line over the byte limit.
 * An event already in the log, equal in every field (keys of `facts` in any order, arrays in order), is not appended
 * again, so a retry after a failed `STATE.md` write only renders.
 */
export function appendOrchestratorEvent(params: AppendOrchestratorEventParams): void {
	const state = loadOrchestratorState({ paths: params.paths })
	const event = checkedEvent({ event: params.event })
	const copies = readOrchestratorLog({ path: params.paths.log }).records.filter(
		(record) => record.id === event.id,
	)
	const wanted = canonicalText({ value: event })
	if (copies.some((copy) => canonicalText({ value: copy }) !== wanted)) {
		throw new OrchestratorFault({
			code: 'event-id-conflict',
			field: 'id',
			message: `event id ${event.id} is already in the log with other content`,
		})
	}
	if (copies.length === 0) {
		appendLine({
			file: params.paths.log,
			line: Buffer.from(`${JSON.stringify(event)}\n`, 'utf8'),
			limit: EVENT_LINE_LIMIT,
		})
	}
	const log = readOrchestratorLog({ path: params.paths.log })
	replaceWhole({
		path: params.paths.render,
		text: renderOrchestratorState({ state, records: log.records }),
	})
}

/** The JSON text of a value with the keys of every object sorted, arrays kept in order. */
function canonicalText(params: { value: unknown }): string {
	return JSON.stringify(params.value, (_key, value: unknown) =>
		value !== null && typeof value === 'object' && !Array.isArray(value)
			? Object.fromEntries(
					Object.entries(value).sort(([left], [right]) =>
						left < right ? -1 : left > right ? 1 : 0,
					),
				)
			: value,
	)
}

/** The event as the one event check reads it; an `event-invalid` fault keeping the check's field and message. */
function checkedEvent(params: { event: OrchestratorEvent }): OrchestratorEvent {
	try {
		return parseOrchestratorEvent({ text: JSON.stringify(params.event) })
	} catch (error) {
		if (!(error instanceof OrchestratorFault)) throw error
		throw new OrchestratorFault({
			code: 'event-invalid',
			field: error.field,
			message: `event: ${error.message}`,
		})
	}
}
