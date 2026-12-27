/**
 * The parts every lock file of the cli shares, whatever else its text names: created exclusively, read as bytes,
 * its writer told running or gone by pid and start time, and a stale one set aside so that of two takers one wins.
 */
import { randomUUID } from 'node:crypto'
import { linkSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { fillMessage } from './knowledge/standard/fill-message.ts'
import {
	LOCK_ASIDE_SUFFIX,
	LOCK_WRITE_SUFFIX,
	PID_LOCK_NESTED,
	PID_LOCK_POLL_MS,
	START_TIME_SHAPE,
} from './pid-lock.constants.ts'
import { LINE_FEED } from './print/print.constants.ts'
import { isProcessAlive } from './process-alive.ts'
import { ownProcessStartTime, processStartTime } from './process-start-time.ts'
import { createSystemClock } from './progress/system-clock.ts'

import type {
	LockFound,
	LockPutBack,
	LockWriter,
	PidCheck,
	PidLockTake,
	WriterState,
} from './pid-lock.types.ts'

/** The resolved paths of the locks this process holds: a take adds, a release deletes. */
const heldLocks = new Set<string>()

/**
 * Creates the lock file holding `text`; false when one is there. The text is written beside it first, then linked
 * into place (exclusive and atomic): another taker never reads the lock empty and judges it stale.
 */
export function createLockFile(params: { lockPath: string; text: string }): boolean {
	const written = writeBeside(params)
	try {
		linkSync(written, params.lockPath)
		return true
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
		return false
	} finally {
		rmSync(written, { force: true })
	}
}

/** Puts `text` in the lock file in place of what it holds: written beside it, then renamed over it, never seen empty. */
export function replaceLockFile(params: { lockPath: string; text: string | Buffer }): void {
	const written = writeBeside(params)
	try {
		renameSync(written, params.lockPath)
	} finally {
		rmSync(written, { force: true })
	}
}

/** `text` written to a file of its own beside the lock (a name no other writer uses): its path. */
function writeBeside(params: { lockPath: string; text: string | Buffer }): string {
	const written = `${params.lockPath}.${process.pid}-${randomUUID()}${LOCK_WRITE_SUFFIX}`
	writeFileSync(written, params.text)
	return written
}

/** The bytes of the lock file, or undefined when there is none. */
export function readLockBytes(lockPath: string): Buffer | undefined {
	try {
		return readFileSync(lockPath)
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
		return undefined
	}
}

/**
 * The writer a lock's text names: its pid on the line after the `fields` lines the lock holds first (its own data,
 * none by default), its start time on the next. A pid that is no positive integer, or an empty start time, is none.
 */
export function lockWriterOfText(params: { text: string; fields?: number }): LockWriter {
	const lines = params.text.trim().split(LINE_FEED)
	const at = params.fields ?? 0
	const pid = Number(lines[at])
	const started = lines[at + 1]
	return {
		pid: Number.isSafeInteger(pid) && pid > 0 ? pid : undefined,
		started: started === undefined || started === '' ? undefined : started,
	}
}

/**
 * The lock's writer still runs: its pid is alive and, when the lock holds a start time that can be compared, that
 * pid started then (another start time is a reused pid). One that cannot be told apart counts as running.
 */
export function isWriterRunning(params: { writer: LockWriter; check?: PidCheck }): boolean {
	return writerStateOf(params) !== 'gone'
}

/**
 * What the lock's `writer` is: gone (no pid, no process holds it, or one started at another time), running (the
 * recorded start time is the one read now), or unconfirmed (a process holds the pid and nothing tells it apart: no
 * start recorded, one of another format, or one that cannot be read now).
 */
export function writerStateOf(params: { writer: LockWriter; check?: PidCheck }): WriterState {
	const { writer, check } = params
	if (writer.pid === undefined) return 'gone'
	if (!(check?.isAlive ?? isProcessAlive)(writer.pid)) return 'gone'
	if (writer.started === undefined || START_TIME_SHAPE.test(writer.started)) return 'unconfirmed'
	const started = startTimeOfWriter({ pid: writer.pid, check })
	if (started === undefined) return 'unconfirmed'
	return started === writer.started ? 'running' : 'gone'
}

/** The start time of `pid`: through the injected check when given, else this process's cached own start, else read. */
function startTimeOfWriter(params: {
	pid: number
	check: PidCheck | undefined
}): string | undefined {
	const { pid, check } = params
	if (check?.startTimeOf !== undefined) return check.startTimeOf(pid)
	return pid === process.pid ? ownProcessStartTime() : processStartTime(pid)
}

/** The writer is confirmed running: its pid is held and its recorded start time is the one read now. */
export function isWriterConfirmed(params: { writer: LockWriter; check?: PidCheck }): boolean {
	return writerStateOf(params) === 'running'
}

/**
 * Moves away the stale lock read as `found`, by a rename to `aside` (a name no other taker uses): true once it is
 * gone. False when another taker went first: its rename left nothing here, or what the rename caught is the lock
 * that taker made since, which goes back unless a lock is there again.
 */
export function setStaleLockAside(params: {
	lockPath: string
	found: Buffer
	aside: string
}): boolean {
	const { lockPath, aside } = params
	const caught = moveLockAside({ lockPath, aside })
	if (caught === undefined) return false
	const stale = caught.equals(params.found)
	if (!stale) putLockBack({ lockPath, aside })
	else rmSync(aside, { force: true })
	return stale
}

/**
 * Takes the lock at `lockPath`, written exclusively naming this process and its start time. A lock whose writer is
 * gone is set aside and the take tries again; an empty one is waited for, then set aside once the deadline passed; a
 * live holder is polled until `deadlineMs` passed since the first try, then answered. A lock in this process's holder
 * set throws `PID_LOCK_NESTED`: a hold never nests. A lock naming this pid that the holder set lacks is a leftover (a
 * crashed holder whose pid was reused): answered gone, set aside, and taken.
 */
export function takePidLock(params: { lockPath: string; deadlineMs: number }): PidLockTake {
	const { lockPath } = params
	const text = ownLockText()
	const clock = createSystemClock()
	const deadline = clock.now() + params.deadlineMs
	for (;;) {
		if (createLockFile({ lockPath, text })) {
			heldLocks.add(resolve(lockPath))
			return { taken: true }
		}
		const found = readLockBytes(lockPath)
		if (found === undefined) continue
		const passed = clock.now() >= deadline
		const writer = lockFoundOf({ lockPath, found })
		if (writer.state === 'gone' || (writer.state === 'empty' && passed)) {
			setStaleLockAside({ lockPath, found, aside: asidePathOf(lockPath) })
			continue
		}
		if (writer.state === 'running' && passed) return { heldBy: writer.holder }
		clock.sleep(PID_LOCK_POLL_MS)
	}
}

/**
 * What the lock's bytes `found` name: a running writer, none yet (empty: its writer is between creating and filling
 * it), or a writer gone. Throws `PID_LOCK_NESTED` only when they name a lock in this process's holder set; a lock
 * naming this pid that the set lacks is a leftover, answered gone.
 */
function lockFoundOf(params: { lockPath: string; found: Buffer }): LockFound {
	if (params.found.length === 0) return { state: 'empty' }
	const writer = lockWriterOfText({ text: params.found.toString('utf8') })
	if (writer.pid === process.pid) {
		// this process's holder set judges its own pid, never the lock's text
		if (heldLocks.has(resolve(params.lockPath))) {
			throw new Error(fillMessage({ template: PID_LOCK_NESTED, values: { lock: params.lockPath } }))
		}
		return { state: 'gone' }
	}
	if (writer.pid === undefined || !isWriterRunning({ writer })) return { state: 'gone' }
	const holder =
		writer.started === undefined
			? { pid: writer.pid }
			: { pid: writer.pid, started: writer.started }
	return { state: 'running', holder }
}

/** A name beside the lock no other taker uses: where a stale lock is renamed to be set aside. */
function asidePathOf(lockPath: string): string {
	return `${lockPath}.${process.pid}-${randomUUID()}${LOCK_ASIDE_SUFFIX}`
}

/** Releases the lock this process holds at `lockPath`: removed only when it is still this process's, else put back. */
export function releasePidLock(params: { lockPath: string }): void {
	const { lockPath } = params
	const aside = asidePathOf(lockPath)
	const caught = moveLockAside({ lockPath, aside })
	if (caught !== undefined) {
		if (caught.toString('utf8') === ownLockText()) rmSync(aside, { force: true })
		else putLockBack({ lockPath, aside })
	}
	heldLocks.delete(resolve(lockPath))
}

/** The bytes in place at `lockPath` are this process's lock text. */
export function holdsPidLock(params: { lockPath: string }): boolean {
	return readLockBytes(params.lockPath)?.toString('utf8') === ownLockText()
}

/** Renames the lock at `lockPath` to `aside`: the caught bytes, or undefined when none was there to move or read back. */
export function moveLockAside(params: { lockPath: string; aside: string }): Buffer | undefined {
	try {
		renameSync(params.lockPath, params.aside)
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
		return undefined
	}
	return readLockBytes(params.aside)
}

/** Links the lock at `aside` back to `lockPath` unless one is in place; the aside is removed either way. */
export function putLockBack(params: { lockPath: string; aside: string }): LockPutBack {
	try {
		linkSync(params.aside, params.lockPath)
		return 'back'
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
		return 'occupied'
	} finally {
		rmSync(params.aside, { force: true })
	}
}

/** The text a lock this process takes holds: its pid, then its start time. */
function ownLockText(): string {
	return `${process.pid}${LINE_FEED}${ownProcessStartTime() ?? ''}${LINE_FEED}`
}
