import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { releasePidLock, takePidLock } from '../pid-lock.ts'
import { replaceWhole } from './publish.ts'
import {
	RECORD_LOCK_FILE,
	RECORD_LOCK_REFUSAL,
	RECORD_LOCK_UNKNOWN_START,
	RECORD_LOCK_WAIT_MS,
} from './update-record.constants.ts'

import type {
	UpdateRecordOutcome,
	UpdateRecordParams,
	WithRecordLockOutcome,
	WithRecordLockParams,
} from './update-record.types.ts'

/**
 * Updates the record at `path` under the record lock: reads it, applies one update, writes the whole text.
 * A lock not taken within the wait refuses, naming its holder, and writes nothing; an update that refuses writes
 * nothing. The hold is synchronous: nothing awaits between the take and the release.
 *
 * @intent write one record read-modify-write under the lot's record lock
 * @internal
 */
export function updateRecord(params: UpdateRecordParams): UpdateRecordOutcome {
	const { path, lockFolder, update } = params
	mkdirSync(dirname(path), { recursive: true })
	const held = withRecordLock({
		path,
		lockFolder,
		run: function applyUpdate(): UpdateRecordOutcome {
			const answer = update(existsSync(path) ? readFileSync(path, 'utf8') : undefined)
			if ('refuse' in answer) return { refused: answer.refuse, by: 'update' }
			if ('keep' in answer) return { kept: true }
			replaceWhole({
				path,
				text: answer.text,
				afterTemporaryWritten: params.afterTemporaryWritten,
			})
			return { written: answer.text }
		},
	})
	return 'refused' in held ? { refused: held.refused, by: 'lock' } : held.ran
}

/**
 * Runs `run` inside one hold of the record lock of `lockFolder`. A lock not taken within the wait refuses, naming
 * `path` and the lock's holder, and runs nothing. The hold is synchronous: nothing awaits between the take and the
 * release.
 *
 * @intent hold the lot's record lock around one synchronous write of its records
 * @internal
 */
export function withRecordLock<Result>(
	params: WithRecordLockParams<Result>,
): WithRecordLockOutcome<Result> {
	const { path, lockFolder, run } = params
	mkdirSync(lockFolder, { recursive: true })
	const lockPath = join(lockFolder, RECORD_LOCK_FILE)
	const take = takePidLock({ lockPath, deadlineMs: RECORD_LOCK_WAIT_MS })
	if ('heldBy' in take) {
		return {
			refused: fillMessage({
				template: RECORD_LOCK_REFUSAL,
				values: {
					path,
					pid: String(take.heldBy.pid),
					started: take.heldBy.started ?? RECORD_LOCK_UNKNOWN_START,
				},
			}),
		}
	}
	try {
		return { ran: run() }
	} finally {
		releasePidLock({ lockPath })
	}
}
