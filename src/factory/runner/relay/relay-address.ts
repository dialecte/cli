import { basename, join } from 'node:path'

import { sessionLockPath } from '../session-lock.ts'
import { stationRefusalOf } from '../station/station-refusal.ts'
import { RELAY_ADDRESS_LIMIT, RELAY_LOCK_SUFFIX, RELAY_SOCKET_SUFFIX } from './relay.constants.ts'

import type { StationRunRefusal } from '../station/station-run.types.ts'
import type { RelayAddress } from './relay.types.ts'

/**
 * The socket address of a session in the relay folder: `<folder>/<h>.sock`, `h` the hash that names the session's
 * lock (derived, never recorded), or `relay-address-too-long` past `RELAY_ADDRESS_LIMIT` bytes.
 */
export function relayAddressOf(params: {
	folder: string
	agentId: string
	sessionId: string
}): RelayAddress | StationRunRefusal {
	const { folder, agentId, sessionId } = params
	const hash = basename(sessionLockPath({ agentId, sessionId }), RELAY_LOCK_SUFFIX)
	const path = join(folder, `${hash}${RELAY_SOCKET_SUFFIX}`)
	if (Buffer.byteLength(path) > RELAY_ADDRESS_LIMIT) {
		return stationRefusalOf({
			refusal: 'relay-address-too-long',
			values: { path, limit: RELAY_ADDRESS_LIMIT },
		})
	}
	return { path }
}
