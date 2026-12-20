/**
 * One owner per session id and the close (design SO4-A sections 3 and 6, cases B-10 and B-11): the lock file of a
 * session under the state home, taken before a resume or load and right after a new, refused while a live writer
 * holds it (naming its pid), taken over from a gone writer, never written for an id holding a line feed; a close sends
 * `session/close` when the agent can and always releases the lock.
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { processStartTime } from '../../lib/process-start-time.ts'
import {
	LIFECYCLE_SCRIPT,
	LIFECYCLE_SCRIPT_WITHOUT_CLOSE,
	lifecycleKitOf,
	lockFilesOf,
	lockFolderOf,
	openOf,
	requestsOf,
} from './__tests__/lifecycle-kit.ts'
import { sessionLockPath, takeSessionLock } from './session-lock.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeAcpScript } from './__tests__/fake-acp-script.types.ts'
import type { RunnerSession } from './runner.types.ts'
import type { SessionLock } from './session-lock.types.ts'
import type { ChildProcess } from 'node:child_process'

const kit = lifecycleKitOf()
const children: ChildProcess[] = []

afterEach(async () => {
	children.splice(0).forEach((child) => child.kill('SIGKILL'))
	await kit.cleanup()
})

const AGENT_ID = 'agent-a'

/** The lock file of a session as design section 6 names it: the first 16 hex of sha256 of `<row id>\n<session id>`. */
function lockPathOf(params: { stateFolder: string; sessionId: string }): string {
	const hash = createHash('sha256')
		.update(`${AGENT_ID}\n${params.sessionId}`)
		.digest('hex')
		.slice(0, 16)
	return join(lockFolderOf(params.stateFolder), `${hash}.lock`)
}

/** A lock file written by hand, as a writer `pid` that started at `started` would have. */
function writeLockOf(params: {
	stateFolder: string
	sessionId: string
	pid: number
	started: string
	lines?: readonly string[]
}): string {
	const path = lockPathOf(params)
	mkdirSync(lockFolderOf(params.stateFolder), { recursive: true })
	const head = params.lines ?? ['runner-session-lock', '1']
	writeFileSync(
		path,
		`${[...head, AGENT_ID, params.sessionId, String(params.pid), params.started].join('\n')}\n`,
	)
	return path
}

/** A process that runs until the case ends: the live writer of a lock. */
function liveWriter(): { pid: number; started: string } {
	const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
	children.push(child)
	const pid = child.pid ?? 0
	return { pid, started: processStartTime(pid) ?? '' }
}

/** The pid of a process that has exited: the gone writer of a lock. */
function gonePid(): number {
	return spawnSync(process.execPath, ['-e', '']).pid
}

/** Takes the lock, the call inside `expect` so that a stub or a refusal fails there. */
function takenBy(params: Parameters<typeof takeSessionLock>[0]): SessionLock {
	let taken: ReturnType<typeof takeSessionLock> | undefined
	expect((taken = takeSessionLock(params))).toHaveProperty('release')
	return taken as SessionLock
}

describe('takeSessionLock: the lock file of a session', () => {
	it('a session of a row -> one file named by the hash of row id and session id under the state home, holding the writer', () => {
		const fake = kit.fakeOf()
		const stateHome = { environment: { XDG_STATE_HOME: fake.folder } }
		const location = { stateHome, agentId: AGENT_ID, sessionId: 'session-a' }

		expect(sessionLockPath(location)).toBe(
			lockPathOf({ stateFolder: fake.folder, sessionId: 'session-a' }),
		)
		const taken = takenBy(location)
		const [first, version, agentId, sessionId, pid, started] = readFileSync(
			taken.path,
			'utf8',
		).split('\n')
		expect({ first, version, agentId, sessionId, pid, started }).toEqual({
			first: 'runner-session-lock',
			version: '1',
			agentId: AGENT_ID,
			sessionId: 'session-a',
			pid: String(process.pid),
			started: processStartTime(process.pid),
		})
		expect(taken.path).toBe(lockPathOf({ stateFolder: fake.folder, sessionId: 'session-a' }))
		taken.release()
		expect(existsSync(taken.path)).toBe(false)
	})

	it.each<{ name: string; lines: readonly string[] }>([
		{ name: 'another first line', lines: ['other-lock', '1'] },
		{ name: 'another schema version', lines: ['runner-session-lock', '2'] },
	])('a lock with $name -> lock-unreadable, left as it is, never taken', ({ lines }) => {
		const fake = kit.fakeOf()
		const path = writeLockOf({
			stateFolder: fake.folder,
			sessionId: 'session-a',
			pid: gonePid(),
			started: 'Mon Jan  1 00:00:00 2024',
			lines,
		})
		const before = readFileSync(path, 'utf8')

		expect(
			takeSessionLock({
				stateHome: { environment: { XDG_STATE_HOME: fake.folder } },
				agentId: AGENT_ID,
				sessionId: 'session-a',
			}),
		).toMatchObject({ refusal: 'lock-unreadable' })
		expect(readFileSync(path, 'utf8')).toBe(before)
	})

	it('a session id holding a line feed -> session-id-unsafe, no lock file', () => {
		const fake = kit.fakeOf()

		expect(
			takeSessionLock({
				stateHome: { environment: { XDG_STATE_HOME: fake.folder } },
				agentId: AGENT_ID,
				sessionId: 'session\nx',
			}),
		).toMatchObject({ refusal: 'session-id-unsafe' })
		expect(lockFilesOf(fake.folder)).toEqual([])
	})
})

describe('openSession: one owner per session id', () => {
	it('a session id whose lock a live process holds -> session-owned naming its pid, nothing sent, the lock kept', async () => {
		const fake = kit.fakeOf()
		const writer = liveWriter()
		const path = writeLockOf({ stateFolder: fake.folder, sessionId: 'session-a', ...writer })
		const before = readFileSync(path, 'utf8')
		const connection = await kit.start({ fake })
		const opened = connection.openSession(openOf({ how: 'load' }))

		await expect(opened).resolves.toMatchObject({
			refusal: 'session-owned',
			line: expect.stringContaining(String(writer.pid)),
		})
		expect(requestsOf({ fake, method: 'session/load' })).toEqual([])
		expect(readFileSync(path, 'utf8')).toBe(before)
	})

	it('the same runner opening its own held id again -> session-owned naming its own pid, nothing sent', async () => {
		const fake = kit.fakeOf()
		const connection = await kit.start({ fake })
		await expect(connection.openSession(openOf())).resolves.toHaveProperty('sessionId')

		const again = connection.openSession(openOf({ how: 'load' }))

		await expect(again).resolves.toMatchObject({
			refusal: 'session-owned',
			line: expect.stringContaining(String(process.pid)),
		})
		expect(requestsOf({ fake, method: 'session/load' })).toEqual([])
		expect(lockFilesOf(fake.folder)).toHaveLength(1)
	})

	it('a session id whose lock a gone writer left -> the lock taken, the session opened', async () => {
		const fake = kit.fakeOf()
		const path = writeLockOf({
			stateFolder: fake.folder,
			sessionId: 'session-a',
			pid: gonePid(),
			started: 'Mon Jan  1 00:00:00 2024',
		})
		const connection = await kit.start({ fake })
		const opened = connection.openSession(openOf({ how: 'resume' }))

		await expect(opened).resolves.toMatchObject({ sessionId: 'session-a', how: 'resume' })
		const lines = readFileSync(path, 'utf8').split('\n')
		expect(lines[4]).toBe(String(process.pid))
		expect(lockFilesOf(fake.folder)).toHaveLength(1)
	})

	it('a session id holding a line feed -> session-id-unsafe, nothing sent, no lock file', async () => {
		const fake = kit.fakeOf()
		const connection = await kit.start({ fake })
		const opened = connection.openSession(openOf({ how: 'resume', sessionId: 'session\nx' }))

		await expect(opened).resolves.toMatchObject({ refusal: 'session-id-unsafe' })
		expect(requestsOf({ fake, method: 'session/resume' })).toEqual([])
		expect(lockFilesOf(fake.folder)).toEqual([])
	})

	it('a new session whose id holds a line feed -> session-id-unsafe, no lock file', async () => {
		const script: FakeAcpScript = {
			...LIFECYCLE_SCRIPT,
			session: { ...LIFECYCLE_SCRIPT.session, sessionId: 'session\nx' },
		}
		const fake = kit.fakeOf({ script })
		const connection = await kit.start({ fake })
		const opened = connection.openSession(openOf())

		await expect(opened).resolves.toMatchObject({ refusal: 'session-id-unsafe' })
		expect(lockFilesOf(fake.folder)).toEqual([])
	})
})

describe('close: the session closed and its lock released', () => {
	it.each<{ name: string; script: FakeAcpScript; sent: readonly object[] }>([
		{
			name: 'an agent that can close -> session/close sent',
			script: LIFECYCLE_SCRIPT,
			sent: [{ sessionId: 'session-a' }],
		},
		{
			name: 'an agent that cannot close -> no request',
			script: LIFECYCLE_SCRIPT_WITHOUT_CLOSE,
			sent: [],
		},
	])('$name, lock file gone', async ({ script, sent }) => {
		const fake = kit.fakeOf({ script })
		const connection = await kit.start({ fake })
		const opened = connection.openSession(openOf())
		await expect(opened).resolves.toHaveProperty('sessionId')
		const session = (await opened) as RunnerSession
		expect(lockFilesOf(fake.folder)).toHaveLength(1)

		await session.close()

		const closed = requestsOf({ fake, method: 'session/close' })
		expect(closed.map((message) => message.params)).toMatchObject(sent)
		expect(lockFilesOf(fake.folder)).toEqual([])
	})
})

describe('openSession: a lock refused after session/new closes the agent session', () => {
	it('a new session whose id a live process holds -> session-owned, session/close sent for that id, the held lock kept', async () => {
		const fake = kit.fakeOf()
		const writer = liveWriter()
		const path = writeLockOf({ stateFolder: fake.folder, sessionId: 'session-a', ...writer })
		const before = readFileSync(path, 'utf8')
		const connection = await kit.start({ fake })

		await expect(connection.openSession(openOf())).resolves.toMatchObject({
			refusal: 'session-owned',
		})
		expect(requestsOf({ fake, method: 'session/close' }).map((message) => message.params)).toEqual([
			{ sessionId: 'session-a' },
		])
		expect(readFileSync(path, 'utf8')).toBe(before)
	})

	it('a new session whose id holds a line feed -> session-id-unsafe, session/close sent for that id', async () => {
		const script: FakeAcpScript = {
			...LIFECYCLE_SCRIPT,
			session: { ...LIFECYCLE_SCRIPT.session, sessionId: 'session\nx' },
		}
		const fake = kit.fakeOf({ script })
		const connection = await kit.start({ fake })

		await expect(connection.openSession(openOf())).resolves.toMatchObject({
			refusal: 'session-id-unsafe',
		})
		expect(requestsOf({ fake, method: 'session/close' }).map((message) => message.params)).toEqual([
			{ sessionId: 'session\nx' },
		])
	})
})
