import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	createLockFile,
	isWriterRunning,
	lockWriterOfText,
	readLockBytes,
	setStaleLockAside,
} from '../../lib/pid-lock.ts'
import { ownProcessStartTime } from '../../lib/process-start-time.ts'
import { stateFolder } from '../../lib/store/state-folder.ts'
import { refusalOf } from './refusal.ts'
import { SESSION_LOCK_FIRST_LINE, SESSION_LOCK_VERSION } from './runner.constants.ts'
import {
	SESSION_LOCK_ASIDE_INFIX,
	SESSION_LOCK_FIELDS,
	SESSION_LOCK_FOLDERS,
	SESSION_LOCK_HASH_LENGTH,
	SESSION_LOCK_LINE_SEPARATOR,
	SESSION_LOCK_SUFFIX,
	SESSION_LOCK_TAKE_ATTEMPTS,
} from './session-lock.constants.ts'

import type { RunnerRefusal } from './runner.types.ts'
import type { SessionLock, SessionLockLocation } from './session-lock.types.ts'

/** The lock file of a session: `<state home>/dialecte/runner/sessions/<h>.lock` (design SO4-A section 6). */
export function sessionLockPath(params: SessionLockLocation): string {
	const hash = createHash('sha256')
		.update(`${params.agentId}${SESSION_LOCK_LINE_SEPARATOR}${params.sessionId}`)
		.digest('hex')
		.slice(0, SESSION_LOCK_HASH_LENGTH)
	return join(
		stateFolder(params.stateHome),
		...SESSION_LOCK_FOLDERS,
		`${hash}${SESSION_LOCK_SUFFIX}`,
	)
}

/**
 * Takes the one-owner lock of a session (R9): a live writer's lock refuses `session-owned` naming its pid, a gone
 * writer's is set aside and taken, an id holding a line feed refuses `session-id-unsafe`, a lock of another format
 * refuses `lock-unreadable`.
 */
export function takeSessionLock(params: SessionLockLocation): SessionLock | RunnerRefusal {
	const { agentId, sessionId } = params
	if (
		sessionId.includes(SESSION_LOCK_LINE_SEPARATOR) ||
		agentId.includes(SESSION_LOCK_LINE_SEPARATOR)
	)
		return refusalOf({ refusal: 'session-id-unsafe', detail: JSON.stringify(sessionId) })
	const path = sessionLockPath(params)
	mkdirSync(dirname(path), { recursive: true })
	const lockText = [
		SESSION_LOCK_FIRST_LINE,
		SESSION_LOCK_VERSION,
		agentId,
		sessionId,
		String(process.pid),
		ownProcessStartTime() ?? '',
	].join(SESSION_LOCK_LINE_SEPARATOR)
	const written = `${lockText}${SESSION_LOCK_LINE_SEPARATOR}`
	for (let attempt = 0; attempt < SESSION_LOCK_TAKE_ATTEMPTS; attempt += 1) {
		if (createLockFile({ lockPath: path, text: written })) return lockOf({ path, written })
		const found = readLockBytes(path)
		// gone since the create refused: the next create decides
		if (found === undefined) continue
		const text = found.toString('utf8')
		const [first, version] = text.split(SESSION_LOCK_LINE_SEPARATOR)
		const writer = lockWriterOfText({ text, fields: SESSION_LOCK_FIELDS })
		if (first !== SESSION_LOCK_FIRST_LINE || version !== SESSION_LOCK_VERSION || !writer.pid)
			return refusalOf({ refusal: 'lock-unreadable', detail: path })
		if (isWriterRunning({ writer }))
			return refusalOf({ refusal: 'session-owned', detail: `pid ${writer.pid} holds ${path}` })
		const aside = `${path}${SESSION_LOCK_ASIDE_INFIX}${process.pid}-${randomUUID()}`
		setStaleLockAside({ lockPath: path, found, aside })
	}
	return refusalOf({ refusal: 'session-owned', detail: `another runner is taking ${path}` })
}

/** A lock this runner took: `release` removes the file while it still holds the text this runner wrote. */
function lockOf(params: { path: string; written: string }): SessionLock {
	const { path, written } = params
	return {
		path,
		release() {
			if (readLockBytes(path)?.toString('utf8') === written) rmSync(path, { force: true })
		},
	}
}
