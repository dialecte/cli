/**
 * A run lock held by a live process that recorded no start time cannot be told from a reused pid: the refusal names
 * the lock file and tells the person to remove it if that process is not this cli, and never tells them to kill it.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { takeRunLock } from './run-lock.ts'

import { describe, expect, it } from 'vitest'

describe('takeRunLock of an unconfirmed holder', () => {
	it('a lock naming a live process that is not this one and no start time → refused with the unconfirmed line: remove the lock if that process is not this cli, no kill', () => {
		const lockFolder = temporaryFolder('run-lock-unconfirmed-')
		mkdirSync(lockFolder, { recursive: true })
		const lockPath = join(lockFolder, 'run.lock')
		const holder = process.ppid
		writeFileSync(lockPath, `${holder}\n`)

		const take = takeRunLock({ lockFolder, name: '0001-repo-x' })
		if ('taken' in take) take.release()

		expect(take).toEqual({
			refused: `0001-repo-x is busy: process ${holder} holds its run lock and its start time is not recorded: if process ${holder} is not running this cli, remove ${lockPath}`,
		})
	})
})
