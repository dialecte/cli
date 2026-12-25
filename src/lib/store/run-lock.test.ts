/**
 * `takeRunLock`: one run lock per lot, taken at once and never waited for. The holders are real second processes that
 * take the lot's `run.lock` themselves (`holdRunLock`), so the cases never read the code under test to set the scene.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { RUN_LOCK_FILE } from '../../../test/two-writers.constants.ts'
import { busyLineOf, holdRunLock } from '../../../test/two-writers.ts'
import { lockWriterOfText } from '../pid-lock.ts'
import { takeRunLock } from './run-lock.ts'

import { describe, expect, it } from 'vitest'

const LOT = '0001-repo-x'

/** The command pages that carry the run-lock refusal, and the words of it that hold no value. */
const COMMAND_PAGES = ['tdd', 'gate', 'lot'] as const
const REFUSAL_WORDS = 'is running a record verb on it; wait for it or stop it'

describe('takeRunLock', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a lock a live process holds → refused at once, naming the lot, the pid and the start time of the holder', async () => {
		const lockFolder = temporaryFolder('run-lock-take-')
		const held = holdRunLock({ lockFolder })
		await held.ready
		const holder = held.holder()

		const take = takeRunLock({ lockFolder, name: LOT })
		if ('taken' in take) take.release()
		await held.release()

		expect(take).toEqual({
			refused: busyLineOf({ name: LOT, pid: holder.pid ?? 0, started: holder.started ?? '' }),
		})
	})

	it('a lock whose holder was killed (SIGKILL) → set aside: taken, the file names this process, and release removes it', async () => {
		const lockFolder = temporaryFolder('run-lock-gone-')
		const held = holdRunLock({ lockFolder })
		await held.ready
		held.kill()
		await held.release()

		const take = takeRunLock({ lockFolder, name: LOT })
		const lockPath = join(lockFolder, RUN_LOCK_FILE)
		const holderOnDisk = existsSync(lockPath)
			? lockWriterOfText({ text: readFileSync(lockPath, 'utf8') }).pid
			: undefined
		if ('taken' in take) take.release()

		expect({
			taken: 'taken' in take,
			holderOnDisk,
			afterRelease: existsSync(lockPath),
		}).toEqual({ taken: true, holderOnDisk: process.pid, afterRelease: false })
	})

	it.each(COMMAND_PAGES)(
		'the %s page of the commands → carries the run-lock refusal line',
		(page) => {
			const text = readFileSync(
				join(import.meta.dirname, '../../../doc/commands', `${page}.md`),
				'utf8',
			)

			// a page wraps its lines: the words are read with every run of white space as one space
			expect({ page, carries: text.replace(/\s+/g, ' ').includes(REFUSAL_WORDS) }).toEqual({
				page,
				carries: true,
			})
		},
	)
})
