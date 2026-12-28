/** A lock is nested, released and numbered under only by its own holder: this process's holder set, never the lock's text. */
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { temporaryFolder } from '../../test/scratch-repository.ts'
import { fillMessage } from './knowledge/standard/fill-message.ts'
import { PID_LOCK_NESTED } from './pid-lock.constants.ts'
import {
	createLockFile,
	moveLockAside,
	putLockBack,
	releasePidLock,
	setStaleLockAside,
	takePidLock,
} from './pid-lock.ts'
import { ownProcessStartTime, processStartTime } from './process-start-time.ts'

import { describe, expect, it } from 'vitest'

import type { PidLockTake } from './pid-lock.types.ts'

const LOCK_NAME = 'held.lock'

/** The pid of a process that ran and is gone: no live process holds it. */
function deadPid(): number {
	const child = spawnSync(process.execPath, ['-e', ''])
	if (child.pid === undefined) throw new Error('no pid for the child process')
	return child.pid
}

/** The text a lock this process takes holds: its pid, then its start time. */
function ownLockText(): string {
	return `${process.pid}\n${ownProcessStartTime() ?? ''}\n`
}

/** The text a lock of the parent process holds, by its real start time. */
function parentLockText(): string {
	return `${process.ppid}\n${processStartTime(process.ppid) ?? ''}\n`
}

/** A lock path in a folder of the test's own, with no lock there. */
function freeLockPath(): string {
	return join(temporaryFolder('dialecte-pid-lock-own-'), LOCK_NAME)
}

/** A lock path of a lock this process took and holds. */
function heldLockPath(): string {
	const lockPath = freeLockPath()
	takePidLock({ lockPath, deadlineMs: 0 })
	return lockPath
}

/** A name for a taker's set-aside file, beside the lock. */
function asideOf(params: { lockPath: string; taker: string }): string {
	return `${params.lockPath}.${params.taker}.aside`
}

/** The names the lock's folder holds. */
function namesBeside(lockPath: string): string[] {
	return readdirSync(dirname(lockPath)).sort()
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

/** What taking the lock at `lockPath` answered, or the message it threw. */
function takeOutcomeOf(lockPath: string): PidLockTake | { thrown: string } {
	try {
		return takePidLock({ lockPath, deadlineMs: 0 })
	} catch (error) {
		return { thrown: (error as Error).message }
	}
}

describe('takePidLock: a lock of this process that its holder set lacks is a leftover', () => {
	it.each([
		{
			title:
				'OL-2: the lock names this process and its real start, this process holds none → taken',
			lockText: ownLockText(),
		},
		{
			title:
				'OL-3: the lock is this pid with no start time (a win32 lock), held by none here → taken',
			lockText: `${process.pid}\n\n`,
		},
	])('$title', ({ lockText }) => {
		const lockPath = freeLockPath()
		writeFileSync(lockPath, lockText)

		const answer = takeOutcomeOf(lockPath)

		expect({
			answer,
			lock: readFileSync(lockPath, 'utf8'),
			again: takeOutcomeOf(lockPath),
		}).toEqual({
			answer: { taken: true },
			lock: ownLockText(),
			again: { thrown: fillMessage({ template: PID_LOCK_NESTED, values: { lock: lockPath } }) },
		})
	})
})

describe('releasePidLock: only the holder releases, and only its own lock', () => {
	it('RL-1: held, released → the lock is removed and a second take is taken, not nested', () => {
		const lockPath = heldLockPath()

		releasePidLock({ lockPath })

		expect({
			namesAfterRelease: namesBeside(lockPath),
			again: takeOutcomeOf(lockPath),
		}).toEqual({ namesAfterRelease: [], again: { taken: true } })
	})

	it("RL-2: held, then the lock replaced by the parent's text, released → the parent's bytes kept, no aside file left", () => {
		const lockPath = heldLockPath()
		const parentText = parentLockText()
		writeFileSync(lockPath, parentText)

		releasePidLock({ lockPath })

		const kept = { lock: readFileSync(lockPath, 'utf8'), names: namesBeside(lockPath) }
		writeFileSync(lockPath, ownLockText())
		expect({ kept, forgotten: takeOutcomeOf(lockPath) }).toEqual({
			kept: { lock: parentText, names: [LOCK_NAME] },
			forgotten: { taken: true },
		})
	})

	it('RL-3: held, the lock gone, released → no throw, and the hold is forgotten: a leftover of this process is taken', () => {
		const lockPath = heldLockPath()
		rmSync(lockPath)

		const thrown = thrownMessageOf(() => releasePidLock({ lockPath }))

		writeFileSync(lockPath, ownLockText())
		expect({ thrown, again: takeOutcomeOf(lockPath) }).toEqual({
			thrown: undefined,
			again: { taken: true },
		})
	})
})

describe('the set-aside of a lock, in steps, between takers', () => {
	it("RC-1: B sets a dead lock aside and creates its own, A moves aside what it finds (B's), C creates its own, A puts back → occupied, the lock is C's, no aside or write file left", () => {
		const lockPath = freeLockPath()
		const dead = `${deadPid()}\nSat Jan  1 00:00:00 2000\n`
		writeFileSync(lockPath, dead)
		function textOf(taker: string): string {
			return `${process.ppid}\n${taker}\n`
		}
		const asideA = asideOf({ lockPath, taker: 'a' })
		setStaleLockAside({
			lockPath,
			found: Buffer.from(dead),
			aside: asideOf({ lockPath, taker: 'b' }),
		})
		createLockFile({ lockPath, text: textOf('b') })
		moveLockAside({ lockPath, aside: asideA })
		createLockFile({ lockPath, text: textOf('c') })

		const put = putLockBack({ lockPath, aside: asideA })

		expect({ put, lock: readFileSync(lockPath, 'utf8'), names: namesBeside(lockPath) }).toEqual({
			put: 'occupied',
			lock: textOf('c'),
			names: [LOCK_NAME],
		})
	})

	it('RC-3: held, A moves it aside, this process releases, A puts it back (back) → this process takes again: taken, the put-back lock is a leftover', () => {
		const lockPath = heldLockPath()
		const aside = asideOf({ lockPath, taker: 'a' })
		moveLockAside({ lockPath, aside })
		releasePidLock({ lockPath })

		const put = putLockBack({ lockPath, aside })

		const again = takeOutcomeOf(lockPath)

		expect({
			put,
			again,
			lock: readFileSync(lockPath, 'utf8'),
			names: namesBeside(lockPath),
		}).toEqual({ put: 'back', again: { taken: true }, lock: ownLockText(), names: [LOCK_NAME] })
	})

	it('RC-4: the lock moved aside cannot be read back (a dangling link stands for one removed meanwhile) → undefined, no throw', () => {
		const lockPath = freeLockPath()
		symlinkSync(join(dirname(lockPath), 'missing'), lockPath)
		let answer: Buffer | undefined

		const thrown = thrownMessageOf(() => {
			answer = moveLockAside({ lockPath, aside: asideOf({ lockPath, taker: 'a' }) })
		})

		expect({ thrown, answer }).toEqual({ thrown: undefined, answer: undefined })
	})
})
