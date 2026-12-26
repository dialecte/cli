/** A branch or a throwaway held between the plan and the act of `lot prune --yes`, each with its kind (the review fixes tests). Real git. */
import { existsSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { LANDING_LOT_FILE, LANDING_NOW } from '../../test/landing-lot.constants.ts'
import {
	landingLotOf,
	lotBranchTipOf,
	removeLotWorktree,
	writeLandedFact,
} from '../../test/landing-lot.ts'
import { headOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import {
	lotPruneArgumentsOf,
	prunedItemsOf,
	recordedRoundOf,
} from '../../test/lot-prune-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { handoverLockPath } from '../lib/handover/handover-lock.ts'
import { registerHandover } from '../lib/handover/handover-store.ts'
import { runLotPrune } from './lot-prune.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { RecordedRound } from '../../test/lot-prune-workspace.types.ts'
import type { KeepKind } from '../lib/cleanup/keep.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { ProcessFolder } from '../lib/worktree/worktree.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The round's change: a fix of the lot's file, the same in the snapshot, the throwaway and the lot's next commit. */
const ROUND_CHANGE = { [LANDING_LOT_FILE]: 'export const x = 11\n' }

/** The pid a process list answers working in a throwaway once the plan is made. */
const LATE_PID = 4242

/** A landed lot (fast-forward on origin, its landed fact) whose worktree an earlier close removed: only its branch left. */
function landedBranchOnly(): LandingLot {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: lot.tip })
	removeLotWorktree(lot)
	return lot
}

/** A store lot with a recorded round throwaway, landed on main by a fast-forward, its landed fact written. */
function landedLotWithRound(): { lot: LandingLot; round: RecordedRound } {
	const lot = landingLotOf()
	const round = recordedRoundOf({ lot, round: 1, changed: ROUND_CHANGE })
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: headOf(lot.worktree) })
	return { lot, round }
}

/** The branch item of `branch` in the lot's part of a `lot prune --json` run, and the branch's tip after the run. */
function branchFateOf(params: { result: CommandResult; lot: LandingLot; branch: string }) {
	return {
		item: prunedItemsOf({ result: params.result, lot: params.lot.name })[`branch ${params.branch}`],
		tip: lotBranchTipOf({ ...params.lot, branch: params.branch }),
	}
}

const HELD_SINCE_PLAN: {
	title: string
	arrange: (lot: LandingLot) => string
	keepKind: KeepKind
}[] = [
	{
		title: 'a hand-over registered pending on the branch',
		keepKind: 'handover',
		arrange: function registerPending(lot) {
			const name = registerHandover({
				root: lot.workspace.repository,
				folder: realpathSync(temporaryFolder('dialecte-handover-')),
				branch: lot.branch,
				now: LANDING_NOW,
			})
			return `a hand-over is pending on it: ${name}`
		},
	},
	{
		title: 'a stash made on the branch',
		keepKind: 'branch',
		arrange: function stashOnBranch(lot) {
			const path = join(realpathSync(temporaryFolder('dialecte-stash-')), 'stash')
			git({ root: lot.workspace.repository, args: ['worktree', 'add', '-q', path, lot.branch] })
			writeFileSync(join(path, LANDING_LOT_FILE), 'export const x = 99\n')
			git({ root: path, args: ['stash', 'push', '-q', '-m', 'a note'] })
			git({ root: lot.workspace.repository, args: ['worktree', 'remove', '--force', path] })
			return 'a stash was made on it'
		},
	},
	{
		title: 'the main checkout switched to the branch',
		keepKind: 'branch',
		arrange: function checkOutInMain(lot) {
			git({ root: lot.workspace.repository, args: ['checkout', '-q', lot.branch] })
			return 'the branch the main checkout is on'
		},
	},
]

describe(
	'lot prune --yes: a branch held between the plan and the delete',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		for (const row of HELD_SINCE_PLAN)
			it(`${row.title} between the plan and the delete → the branch kept with why, its tip untouched`, () => {
				const lot = landedBranchOnly()
				const reasons: string[] = []

				expect(
					((result: CommandResult) => ({
						...branchFateOf({ result, lot, branch: lot.branch }),
						reasons,
					}))(
						runLotPrune(
							lotPruneArgumentsOf({
								lot,
								argv: [lot.name, '--yes'],
								onPlanned: function holdBranch() {
									reasons.push(row.arrange(lot))
								},
							}),
						),
					),
				).toEqual({
					item: { decision: { go: true }, outcome: { kept: reasons[0], keepKind: row.keepKind } },
					tip: lot.tip,
					reasons: [expect.any(String)],
				})
			})
	},
)

const MET_BEFORE_MOVE: {
	title: string
	/** Done once the plan is made: the processes the list answers from then on. */
	atPlan: (round: RecordedRound) => ProcessFolder[]
	kept: string
	keepKind: KeepKind
}[] = [
	{
		title: 'a hand-over lock written in the throwaway',
		atPlan: function writeLock(round) {
			writeFileSync(handoverLockPath(round.path), `${LATE_PID}\n`)
			return []
		},
		kept: 'a hand-over runs in it',
		keepKind: 'handover',
	},
	{
		title: 'a process listed working in the throwaway',
		atPlan: function processIn(round) {
			return [{ pid: LATE_PID, folder: round.path }]
		},
		kept: `a process works in it: pid ${LATE_PID}`,
		keepKind: 'inUse',
	},
]

describe(
	'lot prune --yes: a throwaway held between the plan and its move',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		for (const row of MET_BEFORE_MOVE)
			it(`${row.title} between the plan and its move → kept with why, its folder still there, not moved`, () => {
				const { lot, round } = landedLotWithRound()
				const listed: ProcessFolder[] = []

				expect(
					((result: CommandResult) => ({
						item: prunedItemsOf({ result, lot: lot.name })[`throwaway ${round.path}`],
						there: existsSync(join(round.path, '.git')),
					}))(
						runLotPrune({
							...lotPruneArgumentsOf({
								lot,
								argv: [lot.name, '--yes'],
								onPlanned: function holdThrowaway() {
									listed.push(...row.atPlan(round))
								},
							}),
							listProcesses: function listedSincePlan() {
								return [...listed]
							},
						}),
					),
				).toEqual({
					item: { decision: { go: true }, outcome: { kept: row.kept, keepKind: row.keepKind } },
					there: true,
				})
			})
	},
)
