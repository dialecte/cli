import { readdirSync } from 'node:fs'
import { join } from 'node:path'

import { isWriterRunning, lockWriterOfText, readLockBytes } from '../../../lib/pid-lock.ts'
import { stateFolder } from '../../../lib/store/state-folder.ts'
import { refusalOf } from '../refusal.ts'
import { SESSION_LOCK_FIRST_LINE, SESSION_LOCK_VERSION } from '../runner.constants.ts'
import {
	SESSION_LOCK_FIELDS,
	SESSION_LOCK_FOLDERS,
	SESSION_LOCK_LINE_SEPARATOR,
	SESSION_LOCK_SUFFIX,
} from '../session-lock.constants.ts'

import type { StateFolderLocation } from '../../../lib/store/store.types.ts'
import type { LiveSession, LiveSessions } from './live-sessions.types.ts'

/** The names of the lock files in the folder, sorted; none when there is no folder. */
function lockNamesOf(params: { folder: string }): string[] {
	try {
		return readdirSync(params.folder)
			.filter((name) => name.endsWith(SESSION_LOCK_SUFFIX))
			.sort()
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
		throw error
	}
}

/** What one lock file says: a live session, a line when no runner reads it, nothing when its writer is gone. */
function lockReadingOf(params: {
	path: string
}): { session: LiveSession } | { unreadable: string } | undefined {
	const found = readLockBytes(params.path)
	if (found === undefined) return undefined
	const text = found.toString('utf8')
	const [first, version, agentId, sessionId] = text.split(SESSION_LOCK_LINE_SEPARATOR)
	const writer = lockWriterOfText({ text, fields: SESSION_LOCK_FIELDS })
	if (
		first !== SESSION_LOCK_FIRST_LINE ||
		version !== SESSION_LOCK_VERSION ||
		writer.pid === undefined ||
		agentId === undefined ||
		sessionId === undefined
	) {
		return { unreadable: refusalOf({ refusal: 'lock-unreadable', detail: params.path }).line }
	}
	if (!isWriterRunning({ writer })) return undefined
	return { session: { sessionId, agentId, pid: writer.pid } }
}

/** The sessions whose lock names a running writer, and the lines of the locks no runner reads. */
export function liveSessionsOf(params: { stateHome: StateFolderLocation }): LiveSessions {
	const folder = join(stateFolder(params.stateHome), ...SESSION_LOCK_FOLDERS)
	const sessions: LiveSession[] = []
	const unreadable: string[] = []
	for (const name of lockNamesOf({ folder })) {
		const reading = lockReadingOf({ path: join(folder, name) })
		if (reading === undefined) continue
		if ('session' in reading) sessions.push(reading.session)
		else unreadable.push(reading.unreadable)
	}
	return { sessions, unreadable }
}

/** The live session of an id, or undefined. */
export function liveSessionOf(params: {
	sessionId: string
	stateHome: StateFolderLocation
}): LiveSession | undefined {
	return liveSessionsOf({ stateHome: params.stateHome }).sessions.find(
		(session) => session.sessionId === params.sessionId,
	)
}
