import { basename, join } from 'node:path'

import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { releasePidLock, takePidLock } from '../pid-lock.ts'
import { STATION_VERB } from '../review-rounds/review-rounds.constants.ts'
import {
	STATION_LOCK_FILE,
	STATION_LOCK_LINES,
	STATION_LOCK_WAIT_MS,
} from './station-lock.constants.ts'

import type { PidLockTake } from '../pid-lock.types.ts'
import type { StationLockRun, UnderStationLockParams } from './station-lock.types.ts'

/**
 * Runs `work` under `<lot folder>/station.lock`, waiting for another holder up to `STATION_LOCK_WAIT_MS`, and frees the
 * lock however `work` ends. A lock not taken runs nothing: it answers the refusal naming the holder, or the error of a
 * lock file that cannot be made. What `work` throws passes through.
 *
 * @intent let one station call at a time read, decide and append on a lot
 * @internal
 */
export function underStationLock<Value>(
	params: UnderStationLockParams<Value>,
): StationLockRun<Value> {
	const { lotFolder, work } = params
	return underStationLockFor({ lotFolder, work, verb: STATION_VERB })
}

/**
 * `underStationLock` for a verb other than `lot station`: the same lock, its busy line naming `verb`.
 *
 * @internal
 */
export function underStationLockFor<Value>(
	params: UnderStationLockParams<Value> & { verb: string },
): StationLockRun<Value> {
	const lockPath = join(params.lotFolder, STATION_LOCK_FILE)
	let take: PidLockTake
	try {
		take = takePidLock({ lockPath, deadlineMs: STATION_LOCK_WAIT_MS })
	} catch (error) {
		return { failed: error }
	}
	if ('heldBy' in take) {
		const { pid, started } = take.heldBy
		// a holder with no recorded start time cannot be told from a reused pid: no stop is ever advised for it
		const template =
			started === undefined ? STATION_LOCK_LINES.busyUnconfirmed : STATION_LOCK_LINES.busy
		return {
			refused: fillMessage({
				template,
				values: {
					verb: params.verb,
					lot: basename(params.lotFolder),
					pid: String(pid),
					started: started ?? '',
					lock: lockPath,
				},
			}),
		}
	}
	try {
		return { value: params.work() }
	} finally {
		releasePidLock({ lockPath })
	}
}
