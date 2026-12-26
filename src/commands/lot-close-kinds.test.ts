/** Each outcome `closeHandovers` keeps a worktree with names its kind. */
import { realpathSync } from 'node:fs'

import { LANDING_NOW } from '../../test/landing-lot.constants.ts'
import { landingLotOf, writeLandedFact } from '../../test/landing-lot.ts'
import { landingHostOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import {
	createClosableHandover,
	putFolderAtLog,
	writeHookRecord,
} from '../../test/lot-close-final-record.ts'
import { git } from '../../test/scratch-repository.ts'
import { HANDOVER_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { closeHandovers } from '../lib/handover/close-handovers.ts'
import { closeTargetsOf, settleCloseTargets } from '../lib/handover/close-targets.ts'
import { listWorktrees } from '../lib/worktree/add-worktree.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { ProcessFolder } from '../lib/worktree/worktree.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The outcomes of closing `names` from the main checkout, the processes listed by `listProcesses`. */
function outcomesOf(params: {
	repository: string
	names: string[]
	listProcesses: () => ProcessFolder[] | string
}) {
	const main = realpathSync(params.repository)
	const settled = settleCloseTargets({
		main,
		targets: closeTargetsOf({ main, names: params.names, worktrees: listWorktrees(main) }),
		host: landingHostOf({}).host,
		now: LANDING_NOW,
	})
	return closeHandovers({
		cwd: main,
		runFrom: main,
		settled,
		now: LANDING_NOW,
		spawner: createRecordingSpawner().spawner,
		listProcesses: params.listProcesses,
		scratchRoots: [],
		by: 'lot-close',
	}).map((result) => result.outcome)
}

/** A store lot landed by a fast-forward on origin, its landed fact written, its worktree clean. */
function landedLot(): LandingLot {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: lot.tip })
	return lot
}

/** The outcomes of closing the lot alone. */
function lotOutcomesOf(params: { lot: LandingLot; listProcesses: () => ProcessFolder[] | string }) {
	return outcomesOf({
		repository: params.lot.workspace.repository,
		names: [params.lot.name],
		listProcesses: params.listProcesses,
	})
}

describe('closeHandovers: each outcome names its kind', { timeout: HANDOVER_CASE_TIMEOUT }, () => {
	it('closeHandovers, a final record it cannot write -> failed', () => {
		const lot = createClosableHandover({ index: '0001', tail: 'x', place: 'store' })
		writeHookRecord({ worktree: lot.worktree, head: lot.tip })
		putFolderAtLog(lot.workspace)

		expect(
			outcomesOf({
				repository: lot.workspace.repository,
				names: [lot.handover],
				listProcesses: () => [],
			}),
		).toEqual([
			{
				handover: lot.handover,
				kept: 'final record not kept: EISDIR: illegal operation on a directory, read',
				keepKind: 'failed',
			},
		])
	})

	it("closeHandovers, a second name of a kept worktree -> the first keep's kind", () => {
		const first = createClosableHandover({ index: '0001', tail: 'x', place: 'outside' })
		const second = createClosableHandover({
			index: '0002',
			tail: 'y',
			place: 'outside',
			sharing: first,
			branch: 'feat/y',
		})
		const why = "on feat/y, not on the hand-over's branch feat/x: the worktree holds other work now"

		expect(
			outcomesOf({
				repository: first.workspace.repository,
				names: [first.handover, second.handover],
				listProcesses: () => [],
			}),
		).toEqual([
			{ handover: first.handover, kept: why, keepKind: 'branch' },
			{
				handover: second.handover,
				kept: `the same worktree as ${first.handover}, kept: ${why}`,
				keepKind: 'branch',
			},
		])
	})

	it('catchUpLine, a lot commit that is not known -> unread', () => {
		const lot = createClosableHandover({
			index: '0001',
			tail: 'x',
			place: 'store',
			commit: 'foreign',
		})

		expect(
			outcomesOf({
				repository: lot.workspace.repository,
				names: [lot.handover],
				listProcesses: () => [],
			}),
		).toEqual([
			{
				handover: lot.handover,
				kept: `the lot's commit is not known (look: git -C ${lot.worktree} log; the worktree can be removed by hand with git worktree remove ${lot.worktree}, its records are then gone)`,
				keepKind: 'unread',
			},
		])
	})

	it('whyKeep, a process working in the worktree -> inUse', () => {
		const lot = landedLot()

		expect(
			lotOutcomesOf({ lot, listProcesses: () => [{ pid: 4242, folder: lot.worktree }] }),
		).toEqual([
			{
				handover: lot.name,
				kept: `a process works in ${lot.worktree}: pid 4242`,
				keepKind: 'inUse',
			},
		])
	})

	it('whyKeep, processes that cannot be listed -> processesUnknown', () => {
		const lot = landedLot()
		const unknown = 'the processes cannot be listed: lsof failed'

		expect(lotOutcomesOf({ lot, listProcesses: () => unknown })).toEqual([
			{ handover: lot.name, kept: unknown, keepKind: 'processesUnknown' },
		])
	})

	it('whyKeep, a locked worktree -> locked', () => {
		const lot = landedLot()
		git({ root: lot.repository.root, args: ['worktree', 'lock', lot.worktree] })

		expect(lotOutcomesOf({ lot, listProcesses: () => [] })).toEqual([
			{
				handover: lot.name,
				kept: `locked: ${lot.worktree} (git worktree unlock it first, if it may go)`,
				keepKind: 'locked',
			},
		])
	})
})
