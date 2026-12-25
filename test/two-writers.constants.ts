import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** How long the parent waits for both writers to be ready, and for both to end: a guard against a hang, never a measure of speed. */
export const TWO_WRITERS_BOUND_MS = 60_000

/** The pause between the parent's polls of the barrier, the ready files and the observed file. */
export const TWO_WRITERS_POLL_MS = 5

/** The folder-relative names of the barrier and of a writer's ready file. */
export const BARRIER_FILE = 'barrier'
export const READY_FILE_PREFIX = 'ready-'

/** The two writer processes, by number. */
export const WRITER_NUMBERS = [1, 2] as const

/** The ready file of the held child, and the pause between the parent's polls of it. */
export const HELD_READY_FILE = `${READY_FILE_PREFIX}held`

/** The file the held child writes: when it freed the lock. */
export const RELEASED_AT_FILE = 'released-at'

export const PID_LOCK_MODULE = pathToFileURL(
	join(import.meta.dirname, '../src/lib/pid-lock.ts'),
).href

/** Takes the lot's record lock; after the hold writes `args[3]` as the lot file, notes the time, frees the lock. */
export const HOLD_SCRIPT = `
	const { takePidLock } = await import(args[0])
	if (!('taken' in takePidLock({ lockPath: args[1], deadlineMs: 5000 }))) process.exit(3)
`
export const RELEASE_SCRIPT = `
	const { releasePidLock } = await import(args[0])
	writeFileSync(args[2], args[3])
	writeFileSync(join(folder, '${RELEASED_AT_FILE}'), String(Date.now()))
	releasePidLock({ lockPath: args[1] })
`

/** The run lock's file in the folder of the lot (or hand-over folder, or git folder) it guards. */
export const RUN_LOCK_FILE = 'run.lock'

/** The file `release` writes in the held child's folder: the child then frees the lock. */
export const RUN_LOCK_RELEASE_FILE = 'release-run-lock'

/** The child that only holds the run lock (`args[1]`): waits for the release file, then frees it. */
export const RUN_LOCK_RELEASE_SCRIPT = `
	while (!existsSync(join(folder, '${RUN_LOCK_RELEASE_FILE}'))) await new Promise((resolve) => setTimeout(resolve, 20))
	const { releasePidLock } = await import(args[0])
	releasePidLock({ lockPath: args[1] })
`
