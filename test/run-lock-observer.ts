/**
 * A second process that holds the lot's record lock while the verb under test waits for its write, and reads the lot's
 * run lock just before it frees the record lock: who held the run lock while the verb waited, seen from outside.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { RECORD_LOCK_FILE } from '../src/lib/store/update-record.constants.ts'
import {
	OBSERVE_THEN_RELEASE_SCRIPT,
	OBSERVED_FILE,
	OBSERVER_HOLD_MS,
} from './run-lock-observer.constants.ts'
import { temporaryFolder } from './scratch-repository.ts'
import { HOLD_SCRIPT, PID_LOCK_MODULE, RUN_LOCK_FILE } from './two-writers.constants.ts'
import { startHeldChild } from './two-writers.ts'

import type { HeldChild } from './two-writers.types.ts'

/** The observer: `held` to await, `observedPid` once it exited (the first line of the run lock it read; empty: none). */
export function observeRunLockAtWrite(params: { lotFolder: string }): HeldChild & {
	observedPid: () => string
} {
	const folder = temporaryFolder('run-lock-observer-')
	const held = startHeldChild({
		folder,
		hold: HOLD_SCRIPT,
		release: OBSERVE_THEN_RELEASE_SCRIPT,
		holdMs: OBSERVER_HOLD_MS,
		args: [
			PID_LOCK_MODULE,
			join(params.lotFolder, RECORD_LOCK_FILE),
			join(params.lotFolder, RUN_LOCK_FILE),
		],
	})
	return {
		...held,
		observedPid: function observedPid() {
			return readFileSync(join(folder, OBSERVED_FILE), 'utf8')
		},
	}
}
