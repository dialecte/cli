/** A take of a pid lock: a gone or empty lock taken, a live holder answered, a lock of this process never nested. */
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../test/scratch-repository.ts'
import { takePidLock } from './pid-lock.ts'
import { ownProcessStartTime, processStartTime } from './process-start-time.ts'

import { describe, expect, it } from 'vitest'

/** The pid of a process that ran and is gone: no live process holds it. */
function deadPid(): number {
	const child = spawnSync(process.execPath, ['-e', ''])
	if (child.pid === undefined) throw new Error('no pid for the child process')
	return child.pid
}

/** The real start time of a live process. */
function startTimeOf(pid: number): string {
	const started = processStartTime(pid)
	if (started === undefined) throw new Error(`no start time for pid ${pid}`)
	return started
}

/** The text a lock this process takes holds: its pid, then its start time. */
function ownLockText(): string {
	return `${process.pid}\n${ownProcessStartTime() ?? ''}\n`
}

/** A lock file holding `text` in a folder of the test's own: its path. */
function lockHolding(text: string): string {
	const lockPath = join(temporaryFolder('dialecte-pid-lock-take-'), 'held.lock')
	writeFileSync(lockPath, text)
	return lockPath
}

/** The message `act` threw, or undefined when it threw nothing. */
function thrownMessageOf(act: () => unknown): string | undefined {
	try {
		act()
		return undefined
	} catch (error) {
		return (error as Error).message
	}
}

describe('takePidLock: a lock no live writer holds is taken', () => {
	it.each([
		[
			'P-1: the lock names a dead pid → taken: the lock now names this process',
			{ lockText: () => `${deadPid()}\nSat Jan  1 00:00:00 2000\n` },
		],
		[
			'P-1b: the lock names a live pid with another start time (a reused pid) → taken: the lock now names this process',
			{ lockText: () => `${process.ppid}\nSat Jan  1 00:00:00 2000\n` },
		],
		[
			'P-3: an empty lock, deadline 0 → taken once the deadline passed: the lock now names this process',
			{ lockText: () => '' },
		],
	])('%s', (_title, { lockText }) => {
		const lockPath = lockHolding(lockText())

		const answer = takePidLock({ lockPath, deadlineMs: 0 })

		expect({ answer, lock: readFileSync(lockPath, 'utf8') }).toEqual({
			answer: { taken: true },
			lock: ownLockText(),
		})
	})
})

describe('takePidLock: an empty lock is waited for', () => {
	it('P-3b: an empty lock, deadline 200 ms → taken only once the deadline passed: the lock now names this process', () => {
		const lockPath = lockHolding('')
		const startedAt = Date.now()

		const answer = takePidLock({ lockPath, deadlineMs: 200 })

		expect({
			answer,
			lock: readFileSync(lockPath, 'utf8'),
			waitedTheDeadline: Date.now() - startedAt >= 200,
		}).toEqual({ answer: { taken: true }, lock: ownLockText(), waitedTheDeadline: true })
	})
})

describe('takePidLock: a live holder', () => {
	it('P-2: the lock names the parent process by its real start time, deadline 0 → held by that pid, the lock unchanged', () => {
		const started = startTimeOf(process.ppid)
		const text = `${process.ppid}\n${started}\n`
		const lockPath = lockHolding(text)

		const answer = takePidLock({ lockPath, deadlineMs: 0 })

		expect({ answer, lock: readFileSync(lockPath, 'utf8') }).toEqual({
			answer: { heldBy: { pid: process.ppid, started } },
			lock: text,
		})
	})

	it('P-4: this process took the lock, not released, takes again, deadline 5 s → throws at once that a hold never nests', () => {
		const lockPath = join(temporaryFolder('dialecte-pid-lock-take-'), 'held.lock')
		takePidLock({ lockPath, deadlineMs: 0 })
		const startedAt = Date.now()

		const message = thrownMessageOf(() => takePidLock({ lockPath, deadlineMs: 5000 }))

		expect({ message, underOneSecond: Date.now() - startedAt < 1000 }).toEqual({
			message: `${lockPath} is held by this process already: a hold never nests`,
			underOneSecond: true,
		})
	})
})
