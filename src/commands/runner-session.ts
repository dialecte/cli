import { liveSessionOf } from '../factory/runner/relay/live-sessions.ts'
import { connectRelay } from '../factory/runner/relay/relay-client.ts'
import { stationRefusalOf } from '../factory/runner/station/station-refusal.ts'
import { refusedOf } from './runner-render.ts'

import type { RelayClient } from '../factory/runner/relay/relay.types.ts'
import type { RunnerDeps, StationRunRefusal } from '../factory/runner/station/station-run.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

/** A connection to the relay of the live session of an id, or the refusal: no relay here, not live, unreachable. */
export async function sessionClientOf(params: {
	sessionId: string
	deps: RunnerDeps
}): Promise<RelayClient | StationRunRefusal> {
	const { sessionId, deps } = params
	if (deps.platform === 'win32') {
		return stationRefusalOf({
			refusal: 'relay-not-on-this-platform',
			values: { platform: deps.platform },
		})
	}
	const session = liveSessionOf({ sessionId, stateHome: deps.stateHome })
	if (session === undefined) {
		return stationRefusalOf({ refusal: 'session-not-live', values: { session: sessionId } })
	}
	return await connectRelay({
		session,
		stateHome: deps.stateHome,
		...(deps.uid !== undefined && { uid: deps.uid }),
	})
}

/** The refusal of a relay that closed before `what` it was waited for. */
export function lostOf(params: { sessionId: string; what: string; json: boolean }): CommandResult {
	const { sessionId, what, json } = params
	return refusedOf({
		refusal: stationRefusalOf({
			refusal: 'relay-lost',
			values: { session: sessionId, what },
		}),
		json,
	})
}
