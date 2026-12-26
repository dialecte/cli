/** Each item `lot prune` keeps at its plan's worktree rule or at an act names the kind of its keep. */
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeKeepLine, keptTextOf } from '../../test/keep-decision-workspace.ts'
import { LANDING_LOT_FILE } from '../../test/landing-lot.constants.ts'
import { landingLotOf, removeLotWorktree, writeLandedFact } from '../../test/landing-lot.ts'
import { headOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import {
	lotPruneArgumentsOf,
	prunedItemsOf,
	recordedRoundOf,
} from '../../test/lot-prune-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { planLotPrune } from '../lib/cleanup/plan-lot-prune.ts'
import { GENERIC_NOUNS } from '../lib/host/host.constants.ts'
import { runLotPrune } from './lot-prune.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { RecordedRound } from '../../test/lot-prune-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A store lot landed on main by a fast-forward, its landed fact written, with a recorded round throwaway. */
function landedRound(): { lot: LandingLot; round: RecordedRound } {
	const lot = landingLotOf()
	const round = recordedRoundOf({ lot, round: 1, changed: { 'src/x.ts': 'export const x = 11\n' } })
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: headOf(lot.worktree) })
	return { lot, round }
}

/** A landed lot whose worktree is gone: its branch is its only item. */
function landedBranchOnly(): LandingLot {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: lot.tip })
	removeLotWorktree(lot)
	return lot
}

/** The outcome at `item` of `lot prune <lot> --yes`, something changed once planned or once a throwaway moved. */
function outcomeOf(params: {
	lot: LandingLot
	item: string
	onPlanned?: () => void
	afterThrowawayMove?: (trashed: string) => void
}) {
	const result = runLotPrune(
		lotPruneArgumentsOf({
			lot: params.lot,
			argv: [params.lot.name, '--yes'],
			...(params.onPlanned !== undefined && { onPlanned: params.onPlanned }),
			...(params.afterThrowawayMove !== undefined && {
				afterThrowawayMove: params.afterThrowawayMove,
			}),
		}),
	)
	return prunedItemsOf({ result, lot: params.lot.name })[params.item]?.outcome
}

describe('lot prune acts: each keep names its kind', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('worktreeDecision, processes not known -> processesUnknown', () => {
		const plan = planLotPrune({
			repositories: [
				{
					main: '/ws/repo',
					baseBranch: 'main',
					mainBranch: 'main',
					nouns: GENERIC_NOUNS,
					processes: 'the processes cannot be listed: lsof failed',
					holders: {
						openLots: new Map(),
						stackParents: new Map(),
						damagedStacks: [],
						stashes: new Set(),
						pendingHandovers: new Map(),
						checkedOut: new Map(),
					},
					lots: [
						{
							lot: '0001-repo-x',
							lotFolder: '/ws/repo/.git/dialecte-lots/0001-repo-x',
							state: 'committed',
							simulated: false,
							settled: { canceled: true },
							worktree: { path: '/ws/.worktrees/0001-repo-x', closes: true },
							worktreeGone: false,
							throwaways: [],
							branches: [],
						},
					],
				},
			],
		})

		expect(plan.repositories[0]?.lots[0]?.items[0]?.decision).toEqual({
			kept: 'the processes cannot be listed: lsof failed',
			keepKind: 'processesUnknown',
		})
	})

	it('checkedOutOutcomeOf, a branch checked out since the plan -> branch', () => {
		const lot = landedBranchOnly()
		const path = join(realpathSync(temporaryFolder('dialecte-checkout-')), 'checkout')

		expect(
			outcomeOf({
				lot,
				item: `branch ${lot.branch}`,
				onPlanned: function checkOut() {
					git({ root: lot.workspace.repository, args: ['worktree', 'add', '-q', path, lot.branch] })
				},
			}),
		).toEqual({ kept: `checked out in ${path}`, keepKind: 'branch' })
	})

	it('deleteAtMove, a branch gone since the plan -> gone', () => {
		const lot = landedBranchOnly()

		expect(
			outcomeOf({
				lot,
				item: `branch ${lot.branch}`,
				onPlanned: function deleteBranch() {
					git({ root: lot.workspace.repository, args: ['branch', '-q', '-D', lot.branch] })
				},
			}),
		).toEqual({ kept: 'gone since the plan', keepKind: 'gone' })
	})

	it('deleteRef, a delete git refuses -> failed', () => {
		const lot = landedBranchOnly()
		const refs = join(realpathSync(lot.workspace.repository), '.git', 'refs', 'heads')
		const lock = join(refs, `${lot.branch}.lock`)

		expect(
			outcomeOf({
				lot,
				item: `branch ${lot.branch}`,
				onPlanned: function lockRef() {
					mkdirSync(join(lock, '..'), { recursive: true })
					writeFileSync(lock, '')
				},
			}),
		).toEqual({
			// git adds an advice paragraph after its error
			kept: expect.stringContaining(
				`git update-ref -d refs/heads/${lot.branch} ${lot.tip}: error: cannot lock ref 'refs/heads/${lot.branch}': Unable to create '${lock}': File exists.`,
			),
			keepKind: 'failed',
		})
	})

	it('moveThrowaway, a second proof failing in the trash -> leftInTrash', () => {
		const { lot, round } = landedRound()
		let trashed = ''

		const outcome = outcomeOf({
			lot,
			item: `throwaway ${round.path}`,
			afterThrowawayMove: function change(folder) {
				trashed = realpathSync(folder)
				writeFileSync(join(folder, LANDING_LOT_FILE), 'export const x = 99\n')
			},
		})

		expect(existsSync(trashed)).toBe(true)
		expect(outcome).toEqual({
			kept: `round-1 differs: 1 path(s), first: src/x.ts: left in the trash, still registered: ${trashed}`,
			keepKind: 'leftInTrash',
		})
	})

	it('reprove, a lot kept since the plan -> lot', () => {
		const { lot, round } = landedRound()

		expect(
			outcomeOf({
				lot,
				item: `throwaway ${round.path}`,
				onPlanned: function keepLot() {
					writeKeepLine({ lotFolder: lot.lotFolder })
				},
			}),
		).toEqual({ kept: keptTextOf(), keepKind: 'lot' })
	})
})
