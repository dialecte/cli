/** A sweep counts the items it keeps by the kind each names, over real repositories. */
import { LANDING_NOW } from '../../../test/landing-lot.constants.ts'
import { writeLandedFact } from '../../../test/landing-lot.ts'
import { commitIn, landingHostOf } from '../../../test/landing-repository.ts'
import { writeFiles } from '../../../test/scratch-repository.ts'
import { landedLotOf, targetOf } from '../../../test/settled-lots.ts'
import { runOf, sweep } from '../../../test/sweep-settled.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { sweepLineOf } from './sweep-settled.ts'

import { describe, expect, it } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'
import type { SweepRun } from './sweep-settled.types.ts'

/** Past the grace of a lot whose landing fact is written at `LANDING_NOW`. */
const AGED = new Date(LANDING_NOW.getTime() + 60 * 60_000)

/** A file git status lists, written into the lot's worktree. */
function dirty(lot: LandingLot): void {
	writeFiles({ root: lot.worktree, files: { 'src/notes.ts': 'export const notes = 1\n' } })
}

/** The run of one sweep of the lot's store, no process listed. */
function sweptOnce(lot: LandingLot): SweepRun {
	const { host } = landingHostOf({})
	return runOf(sweep({ lot, now: AGED, host, processes: [], deadline: Number.MAX_SAFE_INTEGER }))
}

describe('a sweep names the kind of each item it keeps', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('sweptOf, a dirty settled worktree -> kept holds keepKind ownFiles', () => {
		const lot = landedLotOf()
		dirty(lot)

		expect(sweptOnce(lot).kept).toEqual([
			{
				lot: lot.name,
				item: 'worktree',
				path: lot.worktree,
				reason: `dirty: 1 path(s) git status lists in ${lot.worktree}`,
				keepKind: 'ownFiles',
			},
		])
	})

	it('runOfSweep, two dirty worktrees -> counts.keeps.ownFiles 2, no texts', () => {
		const lot = landedLotOf()
		const other = targetOf({ lot, later: [] })
		writeLandedFact({ lot: other, tip: other.tip })
		dirty(lot)
		dirty(other)

		expect(sweptOnce(lot).counts).toStrictEqual({ kinds: {}, keeps: { ownFiles: 2 } })
	})

	it('sweepLineOf, two keeps of two kinds -> {m} 2, labels in constant order, no reason text', () => {
		const run: SweepRun = {
			candidates: ['0001-repo-x', '0002-repo-y'],
			closed: [],
			kept: [
				{
					lot: '0001-repo-x',
					item: 'worktree',
					path: '/work/x',
					reason: 'a process works in /work/x: pid 7',
					keepKind: 'inUse',
				},
				{
					lot: '0002-repo-y',
					item: 'worktree',
					path: '/work/y',
					reason: 'dirty: 1 path(s) git status lists in /work/y',
					keepKind: 'ownFiles',
				},
			],
			hostUnread: [],
			leftLots: [],
			reclaimed: [],
			staleLots: [],
			reclaimFailed: undefined,
			counts: { kinds: {}, keeps: { inUse: 1, ownFiles: 1 } },
		}

		expect(sweepLineOf({ run, outside: 0 })).toBe(
			'swept 2 settled lots: closed 0, kept 2 (1 uncommitted only, 1 in use), outside the engine 0',
		)
	})

	it('sweptOf, a dirty worktree with a commit since its landing -> dirty', () => {
		const lot = landedLotOf()
		commitIn({
			root: lot.worktree,
			files: { 'src/later.ts': 'export const later = 1\n' },
			message: 'feat(x): later',
		})
		dirty(lot)

		expect(sweptOnce(lot).kept.map((one) => one.keepKind)).toEqual(['dirty'])
	})
})
