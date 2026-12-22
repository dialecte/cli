import { pairRuns } from './pair-runs.ts'
import { STATION_COUNT_FIELDS } from './station-event.constants.ts'

import type { EventRun, LotEvent } from './event.types.ts'
import type { PairedKey } from './paired-key.types.ts'

/**
 * The step, round and attempt of an event: its own field when it is a number, else its start's when that is a number;
 * only the fields that hold one.
 */
export function pairedKeyOf(params: { event: LotEvent; start: LotEvent | undefined }): PairedKey {
	const { event, start } = params
	const key: PairedKey = {}
	for (const name of STATION_COUNT_FIELDS) {
		const value = [event[name], start?.[name]].find(isNumber)
		if (value !== undefined) key[name] = value
	}
	return key
}

/** The end completed from its start: `{ ...end, ...pairedKeyOf({ event: end, start }) }`. */
export function withStartKey(params: { end: LotEvent; start: LotEvent | undefined }): LotEvent {
	return { ...params.end, ...pairedKeyOf({ event: params.end, start: params.start }) }
}

/** The start event of each paired run, by run. */
export function startsByRun(params: { runs: readonly EventRun[] }): Map<string, LotEvent> {
	const starts = new Map<string, LotEvent>()
	for (const { run, start } of params.runs) if (start !== undefined) starts.set(run, start)
	return starts
}

/** The start of each run `pairRuns` pairs in `events`, by run: the first start of a run. */
export function startsOf(params: { events: LotEvent[] }): Map<string, LotEvent> {
	return startsByRun({ runs: pairRuns({ events: params.events }).runs })
}

/** The start of the event's run, none for an event with no string `run`. */
export function startOf(params: {
	starts: ReadonlyMap<string, LotEvent>
	event: LotEvent
}): LotEvent | undefined {
	const { starts, event } = params
	return typeof event.run === 'string' ? starts.get(event.run) : undefined
}

/** Whether a field holds a number. */
function isNumber(value: unknown): value is number {
	return typeof value === 'number'
}
