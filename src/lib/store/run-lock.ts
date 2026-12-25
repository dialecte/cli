import { basename, join } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { holdsPidLock, releasePidLock, takePidLock } from '../pid-lock.ts'
import { onSignalExit } from '../progress/interrupt-forwarding.ts'
import { lockFolderOf } from './lock-folder.ts'
import { lotFailureExit } from './lot-exits.ts'
import { RUN_LOCK_FILE, RUN_LOCK_LINES } from './run-lock.constants.ts'

import type { CommandResult } from '../command-result.types.ts'
import type {
	HeldRunLock,
	RunLockTake,
	TakeRunLockParams,
	TakeWorktreeRunLockParams,
} from './run-lock.types.ts'

/**
 * Takes the run lock of a lot at once, never waiting: refused when a live process holds it. A holder that was killed
 * is set aside by the pid lock. The lock is freed by `release` and, should the process be ended by a signal first, by
 * its own signal release.
 *
 * @intent take the run lock of a lot for one run verb
 * @internal
 */
export function takeRunLock(params: TakeRunLockParams): RunLockTake {
	const lockPath = join(params.lockFolder, RUN_LOCK_FILE)
	const take = takePidLock({ lockPath, deadlineMs: 0 })
	if ('heldBy' in take) {
		const { pid, started } = take.heldBy
		// a holder with no recorded start time cannot be told from a reused pid: no kill is ever advised for it
		const template = started === undefined ? RUN_LOCK_LINES.busyUnconfirmed : RUN_LOCK_LINES.busy
		return {
			refused: fillMessage({
				template,
				values: { name: params.name, pid: String(pid), started: started ?? '', lock: lockPath },
			}),
		}
	}
	const removeSignalHook = onSignalExit(function releaseOnSignal() {
		releasePidLock({ lockPath })
	})
	return {
		taken: true,
		lockFolder: params.lockFolder,
		release: function releaseRunLock() {
			removeSignalHook()
			releasePidLock({ lockPath })
		},
	}
}

/** The folder that holds the run lock of a run in `worktree`: its lot's folder, else the key the record lock falls back to. */
export function runLockFolderOf(params: { worktree: string }): string {
	return lockFolderOf({
		worktree: params.worktree,
		record: join(params.worktree, RUN_LOCK_FILE),
	})
}

/**
 * Takes the run lock of the lot whose worktree is `worktree` (a worktree of no lot: its git folder, named by the
 * worktree's folder name): the lock, or the refusal as a command result (exit 1; the shared error document with
 * `--json`).
 *
 * @intent take the run lock for a verb run in a worktree
 * @internal
 */
export function takeWorktreeRunLock(
	params: TakeWorktreeRunLockParams,
): HeldRunLock | { refusal: CommandResult } {
	const lotFolder = ownLotFolderOf({ cwd: params.worktree })
	const take = takeRunLock({
		lockFolder: runLockFolderOf({ worktree: params.worktree }),
		name: basename(lotFolder ?? params.worktree),
	})
	if ('refused' in take)
		return { refusal: lotFailureExit({ lines: [take.refused], json: params.json }) }
	return take
}

/** Whether this process holds the run lock in `lockFolder`. */
export function holdsRunLock(params: { lockFolder: string }): boolean {
	return holdsPidLock({ lockPath: join(params.lockFolder, RUN_LOCK_FILE) })
}
