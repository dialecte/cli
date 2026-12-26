/** A keep met at the move of `lot prune --yes`, each with its kind (the keep cleanup tests). Real git. */
import { existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'

import { TRANSITION_DAMAGE } from '../../test/keep-decision-workspace.constants.ts'
import {
	damageLot,
	damagedTextOf,
	goneTextOf,
	keptTextOf,
	writeKeepLine,
} from '../../test/keep-decision-workspace.ts'
import { landingLotOf, removeLotWorktree, writeLandedFact } from '../../test/landing-lot.ts'
import { headOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import {
	lotPruneArgumentsOf,
	prunedItemsOf,
	recordedRoundOf,
	writeWaitingThrowaway,
} from '../../test/lot-prune-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { runLotPrune } from './lot-prune.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { RecordedRound } from '../../test/lot-prune-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The kept text of the cases' keep line. */
const KEPT = keptTextOf()

/** A round's change: a fix of the lot's file. */
const ROUND_CHANGE = { 'src/x.ts': 'export const x = 11\n' }

/** A store lot landed on main by a fast-forward, its landed fact written; with a recorded round throwaway when asked. */
function landedLot(params: { round?: boolean } = {}): {
	lot: LandingLot
	round: RecordedRound | undefined
} {
	const lot = landingLotOf()
	const round =
		params.round === true ? recordedRoundOf({ lot, round: 1, changed: ROUND_CHANGE }) : undefined
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: headOf(lot.worktree) })
	return { lot, round }
}

/** `lot prune <lot> [--yes] --json`, with the seams given. */
function pruned(params: {
	lot: LandingLot
	yes?: boolean
	onPlanned?: () => void
	afterThrowawayMove?: (trashed: string) => void
	spawner?: ReturnType<typeof createRecordingSpawner>['spawner']
}): CommandResult {
	const { lot } = params
	return runLotPrune(
		lotPruneArgumentsOf({
			lot,
			argv: [lot.name, ...(params.yes === true ? ['--yes'] : [])],
			...(params.onPlanned !== undefined && { onPlanned: params.onPlanned }),
			...(params.afterThrowawayMove !== undefined && {
				afterThrowawayMove: params.afterThrowawayMove,
			}),
			...(params.spawner !== undefined && { spawner: params.spawner }),
		}),
	)
}

describe('lot prune --yes: a keep met at the move', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('committed, not kept, a keep written once planned → its worktree kept at the move, its own branch (still checked out by it) kept with the kept text, never checked out; exit 1', () => {
		const { lot } = landedLot()

		expect(
			((result: CommandResult) => ({
				exitCode: result.exitCode,
				items: prunedItemsOf({ result, lot: lot.name }),
				worktree: existsSync(lot.worktree),
			}))(pruned({ lot, yes: true, onPlanned: () => writeKeepLine({ lotFolder: lot.lotFolder }) })),
		).toEqual({
			exitCode: 1,
			items: {
				[`worktree ${lot.worktree}`]: {
					decision: { go: true },
					outcome: { kept: expect.stringContaining(KEPT), keepKind: 'lot' },
				},
				[`branch ${lot.branch}`]: {
					decision: { after: lot.worktree },
					outcome: { kept: expect.stringContaining(KEPT), keepKind: 'lot' },
				},
			},
			worktree: true,
		})
	})

	it('committed, not kept, a recorded throwaway, a keep written once planned → the throwaway kept at its first proof, still in place; exit 1', () => {
		const { lot, round } = landedLot({ round: true })
		if (round === undefined) throw new Error('no round')

		expect(
			((result: CommandResult) => ({
				exitCode: result.exitCode,
				item: prunedItemsOf({ result, lot: lot.name })[`throwaway ${round.path}`],
				there: existsSync(round.path),
			}))(pruned({ lot, yes: true, onPlanned: () => writeKeepLine({ lotFolder: lot.lotFolder }) })),
		).toEqual({
			exitCode: 1,
			item: {
				decision: { go: true },
				outcome: { kept: expect.stringContaining(KEPT), keepKind: 'lot' },
			},
			there: true,
		})
	})

	it('committed, not kept, a recorded throwaway, a keep written once it moved → kept at its second proof: left in the trash, registered, no --force removal started; exit 1', () => {
		const { lot, round } = landedLot({ round: true })
		if (round === undefined) throw new Error('no round')
		const moved: string[] = []
		const { spawner, calls } = createRecordingSpawner()

		expect(
			((result: CommandResult) => ({
				exitCode: result.exitCode,
				item: prunedItemsOf({ result, lot: lot.name })[`throwaway ${round.path}`],
				left: moved.map((trashed) => existsSync(trashed)),
				registered: moved.map((trashed) =>
					git({
						root: lot.workspace.repository,
						args: ['worktree', 'list', '--porcelain'],
					}).includes(`worktree ${trashed}\n`),
				),
				removals: calls.filter((call) =>
					moved.some((trashed) => JSON.stringify(call).includes(trashed)),
				),
			}))(
				pruned({
					lot,
					yes: true,
					spawner,
					afterThrowawayMove: function keepNow(trashed) {
						moved.push(trashed)
						writeKeepLine({ lotFolder: lot.lotFolder })
					},
				}),
			),
		).toEqual({
			exitCode: 1,
			item: {
				decision: { go: true },
				outcome: { kept: expect.stringContaining(KEPT), keepKind: 'leftInTrash' },
			},
			left: [true],
			registered: [true],
			removals: [],
		})
	})

	it('committed, not kept, its worktree gone, its own branch merged and checked out nowhere, a keep written once planned → the branch kept at the move with the kept text; exit 1', () => {
		const { lot } = landedLot()
		removeLotWorktree(lot)

		expect(
			((result: CommandResult) => ({
				exitCode: result.exitCode,
				item: prunedItemsOf({ result, lot: lot.name })[`branch ${lot.branch}`],
			}))(pruned({ lot, yes: true, onPlanned: () => writeKeepLine({ lotFolder: lot.lotFolder }) })),
		).toEqual({
			exitCode: 1,
			item: {
				decision: { go: true },
				outcome: { kept: expect.stringContaining(KEPT), keepKind: 'lot' },
			},
		})
	})

	it('committed, not kept, a waiting throwaway branch (its worktree gone), a keep written once planned → that branch kept at the move with the kept text; exit 1', () => {
		const { lot, round } = landedLot({ round: true })
		if (round === undefined) throw new Error('no round')
		writeWaitingThrowaway({ lot, round })

		expect(
			((result: CommandResult) => ({
				exitCode: result.exitCode,
				item: prunedItemsOf({ result, lot: lot.name })[`branch ${round.branch}`],
			}))(pruned({ lot, yes: true, onPlanned: () => writeKeepLine({ lotFolder: lot.lotFolder }) })),
		).toEqual({
			exitCode: 1,
			item: {
				decision: { go: true },
				outcome: { kept: expect.stringContaining(KEPT), keepKind: 'lot' },
			},
		})
	})

	it('committed, not kept, a recorded throwaway, the lot made damaged once planned → the throwaway kept with the damaged text', () => {
		const { lot, round } = landedLot({ round: true })
		if (round === undefined) throw new Error('no round')

		expect(
			((result: CommandResult) => ({
				item: prunedItemsOf({ result, lot: lot.name })[`throwaway ${round.path}`],
				there: existsSync(round.path),
			}))(pruned({ lot, yes: true, onPlanned: () => damageLot({ lotFolder: lot.lotFolder }) })),
		).toEqual({
			item: {
				decision: { go: true },
				outcome: {
					kept: expect.stringContaining(
						damagedTextOf({ name: lot.name, damage: TRANSITION_DAMAGE }),
					),
					keepKind: 'lot',
				},
			},
			there: true,
		})
	})

	it('committed, not kept, its worktree gone, its own branch merged, the lot made damaged once planned → the branch kept with the damaged text', () => {
		const { lot } = landedLot()
		removeLotWorktree(lot)

		expect(
			prunedItemsOf({
				result: pruned({
					lot,
					yes: true,
					onPlanned: () => damageLot({ lotFolder: lot.lotFolder }),
				}),
				lot: lot.name,
			})[`branch ${lot.branch}`],
		).toEqual({
			decision: { go: true },
			outcome: {
				kept: expect.stringContaining(damagedTextOf({ name: lot.name, damage: TRANSITION_DAMAGE })),
				keepKind: 'lot',
			},
		})
	})

	it('committed, not kept, a recorded throwaway, the lot folder moved out of the store once planned → the throwaway and its branch kept, no longer in the store', () => {
		const { lot, round } = landedLot({ round: true })
		if (round === undefined) throw new Error('no round')

		expect(
			((result: CommandResult) => ({
				throwaway: prunedItemsOf({ result, lot: lot.name })[`throwaway ${round.path}`]?.outcome,
				branch: prunedItemsOf({ result, lot: lot.name })[`branch ${round.branch}`]?.outcome,
				there: existsSync(round.path),
			}))(
				pruned({
					lot,
					yes: true,
					onPlanned: () =>
						renameSync(lot.lotFolder, join(temporaryFolder('dialecte-moved-lot-'), lot.name)),
				}),
			),
		).toEqual({
			throwaway: { kept: expect.stringContaining(goneTextOf(lot.name)), keepKind: 'lot' },
			branch: { kept: expect.stringContaining(goneTextOf(lot.name)), keepKind: 'lot' },
			there: true,
		})
	})
})
