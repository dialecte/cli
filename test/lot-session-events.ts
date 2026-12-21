/** Plain events of a lot's session (session starts, renewals, station starts and ends), no disk, no clock. */
import { SESSION_EPOCH, SESSION_LOT, SESSION_SECOND_MS } from './lot-session-events.constants.ts'

import type { LotEvent } from '../src/lib/events/event.types.ts'
import type {
	SessionEndParams,
	SessionEventParams,
	SessionStationFields,
} from './lot-session-events.types.ts'

/** The time of the nth second of a fixture: strictly increasing, so file order and time order agree. */
export function sessionTimeOf(params: { second: number }): string {
	return new Date(SESSION_EPOCH + params.second * SESSION_SECOND_MS).toISOString()
}

/** One event with a full envelope; `second` places it in time (an `at` in the fields wins). */
export function sessionEvent(params: SessionEventParams): LotEvent {
	const { second, ...rest } = params
	return {
		schema: 1,
		id: `ev-${second}-${String(rest.kind)}`,
		at: sessionTimeOf({ second }),
		lot: SESSION_LOT,
		by: 'host',
		pid: 100,
		cli: '0.0.0',
		simulated: false,
		hostEvent: null,
		...rest,
	} as LotEvent
}

/** A `lot.session-started` event. */
export function sessionStart(params: { second: number; hosts?: string[]; at?: string }): LotEvent {
	const { hosts, ...rest } = params
	return sessionEvent({ kind: 'lot.session-started', by: 'cli', hosts: hosts ?? [], ...rest })
}

/** A `lot.renew-due` event. */
export function renewDue(params: {
	second: number
	reason?: string
	due?: 'steps' | 'rounds' | null
	forced?: boolean
	partial?: boolean
}): LotEvent {
	return sessionEvent({
		second: params.second,
		kind: 'lot.renew-due',
		by: 'cli',
		reason: params.reason ?? 'budget',
		due: params.due === undefined ? 'steps' : params.due,
		steps: 2,
		rounds: 0,
		forced: params.forced ?? false,
		partial: params.partial ?? false,
		running: null,
	})
}

/** A station start. */
export function stationStart(params: SessionStationFields): LotEvent {
	return sessionEvent({ kind: 'station.start', ...params })
}

/** A station end. */
export function stationEnd(params: SessionEndParams): LotEvent {
	const { hostEvent, ...rest } = params
	return sessionEvent({ kind: 'station.end', hostEvent: hostEvent ?? null, ...rest })
}
