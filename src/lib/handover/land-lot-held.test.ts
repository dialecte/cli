/**
 * `landLotHeld` lands only under the run lock of the lot it is asked for, held by this process: a lock that is not held,
 * or one held for another lot's folder, is a programming error naming the lot; the host is asked nothing and no landing
 * is written.
 */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { landingRepository, recordingHost } from '../../../test/land-lot.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { takeRunLock } from '../store/run-lock.ts'
import { landLotHeld } from './land-lot.ts'

import { describe, expect, it } from 'vitest'

import type { LandingRepository } from '../../../test/land-lot.types.ts'
import type { HeldRunLock } from '../store/run-lock.types.ts'

const LOT = '0001-repo-x'
const LANDED_AT = new Date('2026-12-25T10:00:00.000Z')
const NOT_HELD_LINE = `a landing of ${LOT} was asked for without its run lock held: a programming error`

/** What `landLotHeld` threw, or what it answered when it did not (a row then fails on its assertion), the host's calls and the lot folder's state. */
function landingAnswer(params: {
	repository: LandingRepository
	lotFolder: string
	lock: HeldRunLock
}) {
	const { host, calls } = recordingHost()
	let answer: string
	try {
		const landed = landLotHeld({
			lot: LOT,
			worktree: params.repository.worktree,
			branch: 'feat/x',
			base: 'main',
			lotFolder: params.lotFolder,
			host,
			now: LANDED_AT,
			lock: params.lock,
		})
		answer = `answered: ${JSON.stringify(landed)}`
	} catch (error) {
		answer = (error as Error).message
	}
	return {
		answer,
		calls,
		landingWritten: existsSync(join(params.lotFolder, 'landing.json')),
		folder: readdirSync(params.lotFolder).sort(),
	}
}

describe('landLotHeld under the run lock', () => {
	it('a lock this process does not hold (landLotHeld) → the programming error naming the lot, the host asked nothing, no landing written', () => {
		const repository = landingRepository()
		const lotFolder = temporaryFolder('dialecte-land-lot-held-')
		const lock: HeldRunLock = {
			taken: true,
			release: function releaseNothing() {},
			lockFolder: lotFolder,
		}

		const seen = landingAnswer({ repository, lotFolder, lock })

		expect(seen).toEqual({ answer: NOT_HELD_LINE, calls: [], landingWritten: false, folder: [] })
	})

	it("a run lock of another lot's folder passed while this process holds the lot's own lock too (landLotHeld) → the same programming error: only the folder mismatch can throw, the host asked nothing, no landing written", () => {
		const repository = landingRepository()
		const lotFolder = temporaryFolder('dialecte-land-lot-held-')
		const otherFolder = temporaryFolder('dialecte-other-lot-')
		const own = takeRunLock({ lockFolder: lotFolder, name: LOT })
		const other = takeRunLock({ lockFolder: otherFolder, name: 'other' })
		try {
			if (!('taken' in own) || !('taken' in other)) throw new Error('a lock was already busy')

			const seen = landingAnswer({ repository, lotFolder, lock: other })

			expect(seen).toEqual({
				answer: NOT_HELD_LINE,
				calls: [],
				landingWritten: false,
				folder: ['run.lock'],
			})
		} finally {
			if ('taken' in other) other.release()
			if ('taken' in own) own.release()
		}
	})
})
