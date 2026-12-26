/** One writer at a time of a workspace's orchestrator state. */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { releasePidLock, takePidLock } from '../pid-lock.ts'
import { ORCHESTRATOR_PATH_NAMES } from './orchestrator.constants.ts'

import type { UnderStateLockParams, UnderStateLockResult } from './orchestrator.types.ts'

/**
 * Runs `run` holding the state lock, the state folder made first, and releases it however `run` ends; a lock another
 * live process still holds after `waitMs` runs nothing and answers its pid.
 */
// dialecte-allow duplicate-read: the workspace state lock, its wait given by the caller; underStationLock locks one lot station
export function underStateLock<Value>(
	params: UnderStateLockParams<Value>,
): UnderStateLockResult<Value> {
	mkdirSync(params.paths.folder, { recursive: true })
	const lockPath = join(params.paths.folder, ORCHESTRATOR_PATH_NAMES.lock)
	const take = takePidLock({ lockPath, deadlineMs: params.waitMs })
	if ('heldBy' in take) return { heldBy: take.heldBy.pid }
	try {
		return { value: params.run() }
	} finally {
		releasePidLock({ lockPath })
	}
}
