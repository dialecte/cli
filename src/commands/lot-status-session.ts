import { join } from 'node:path'

/**
 * The session part of `lot status` (CB1 section 4): the states that show it, the block `lotStatusOfInput` carries and
 * the line of the text form.
 */
import { readEvents } from '../lib/events/read-events.ts'
import { lotSessionOf, sessionLine } from '../lib/session/lot-session.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { SESSION_STATUS_STATES } from './lot-status.constants.ts'

import type { LotEvent } from '../lib/events/event.types.ts'
import type { LotSession } from '../lib/session/lot-session.types.ts'
import type { TimelineEntry } from '../lib/store/next-station.types.ts'
import type { LotStateName } from '../lib/store/store.types.ts'
import type { LotStatusJson } from './lot-status.types.ts'

/** Whether a lot in `state` shows the session (working, input-required, ready); a closed or failed one shows none. */
export function showsSession(state: LotStateName): boolean {
	return SESSION_STATUS_STATES.some((shown) => shown === state)
}

/** The events of the lot: the ones given, else the file's. */
export function eventsOf(params: {
	lotFolder: string
	events: readonly LotEvent[] | undefined
}): readonly LotEvent[] {
	return params.events ?? readEvents({ file: join(params.lotFolder, STORE_FILES.events) }).events
}

/** The `session` of a status: the session of the events and the walk's timeline; null for a state without the line. */
export function sessionStatusOf(params: {
	state: LotStateName
	events: readonly LotEvent[]
	timeline: TimelineEntry[]
}): LotSession | null {
	return showsSession(params.state)
		? lotSessionOf({ events: params.events, timeline: params.timeline })
		: null
}

/** The session line of a status text; none when the status carries no session. */
export function sessionLinesOf(status: LotStatusJson): string[] {
	return status.session === null ? [] : [sessionLine({ session: status.session, lot: status.lot })]
}
