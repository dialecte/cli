/** A throwaway `lot prune --yes` proves at the move, each with its kind (the throwaway tests). Real git. */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { LANDING_LOT_FILE } from '../../test/landing-lot.constants.ts'
import { landingLotOf, writeLandedFact } from '../../test/landing-lot.ts'
import { headOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import {
	lotPruneArgumentsOf,
	prunedItemsOf,
	recordedRoundOf,
	removalsOf,
	writeKilledRemoving,
} from '../../test/lot-prune-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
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

/** The round's change: a fix of the lot's file, the same in the snapshot, the throwaway and the lot's next commit. */
const ROUND_CHANGE = { [LANDING_LOT_FILE]: 'export const x = 11\n' }

/** A trash path, whatever its time stamp. */
const TRASHED = expect.stringMatching(/\/\.worktrees\/_trash\//)

/** A store lot with a recorded round throwaway, landed on main by a fast-forward, its landed fact written. */
function landedLotWithRound(): { lot: LandingLot; round: RecordedRound } {
	const lot = landingLotOf()
	const round = recordedRoundOf({ lot, round: 1, changed: ROUND_CHANGE })
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: headOf(lot.worktree) })
	return { lot, round }
}

describe('lot prune --yes: a throwaway proved at the move', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a file written into the throwaway after the plan, before its move → kept, its folder where it was', () => {
		const { lot, round } = landedLotWithRound()

		expect(
			((result: CommandResult) => ({
				item: prunedItemsOf({ result, lot: lot.name })[`throwaway ${round.path}`],
				there: existsSync(join(round.path, 'late.txt')),
			}))(
				runLotPrune(
					lotPruneArgumentsOf({
						lot,
						argv: [lot.name, '--yes'],
						onPlanned: function writeLate() {
							writeFileSync(join(round.path, 'late.txt'), 'a late note\n')
						},
					}),
				),
			),
		).toEqual({
			item: {
				decision: { go: true },
				outcome: { kept: expect.stringContaining('late.txt'), keepKind: 'files' },
			},
			there: true,
		})
	})

	it('a file written into the throwaway after its move, before its second proof → left in the trash, still registered, no removal started for it, kept naming the file', () => {
		const { lot, round } = landedLotWithRound()
		const moved: string[] = []
		const { spawner, calls } = createRecordingSpawner()

		expect(
			((result: CommandResult) => ({
				item: prunedItemsOf({ result, lot: lot.name })[`throwaway ${round.path}`],
				left: moved.map((trashed) => existsSync(join(trashed, 'late.txt'))),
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
				runLotPrune(
					lotPruneArgumentsOf({
						lot,
						argv: [lot.name, '--yes'],
						spawner,
						afterThrowawayMove: function writeLate(trashed) {
							moved.push(trashed)
							writeFileSync(join(trashed, 'late.txt'), 'a late note\n')
						},
					}),
				),
			),
		).toEqual({
			item: {
				decision: { go: true },
				outcome: { kept: expect.stringContaining('late.txt'), keepKind: 'leftInTrash' },
			},
			left: [true],
			registered: [true],
			removals: [],
		})
	})

	it('two lot prune --yes at once on one lot → each item moved once, the second run’s outcome kept: gone', () => {
		const { lot, round } = landedLotWithRound()
		const second: CommandResult[] = []

		expect(
			((first: CommandResult) => ({
				first: prunedItemsOf({ result: first, lot: lot.name }),
				second: second.map((result) => prunedItemsOf({ result, lot: lot.name })),
				moves: removalsOf(lot)
					.filter((removal) => removal.item !== 'branch')
					.map((removal) => removal.path)
					.sort(),
			}))(
				runLotPrune(
					lotPruneArgumentsOf({
						lot,
						argv: [lot.name, '--yes'],
						onPlanned: function pruneMeanwhile() {
							second.push(runLotPrune(lotPruneArgumentsOf({ lot, argv: [lot.name, '--yes'] })))
						},
					}),
				),
			),
		).toEqual({
			first: expect.objectContaining({
				[`worktree ${lot.worktree}`]: {
					decision: { go: true },
					outcome: { kept: expect.stringContaining('gone'), keepKind: 'gone' },
				},
				[`throwaway ${round.path}`]: {
					decision: { go: true },
					outcome: { kept: expect.stringContaining('gone'), keepKind: 'gone' },
				},
			}),
			second: [
				expect.objectContaining({
					[`worktree ${lot.worktree}`]: { decision: { go: true }, outcome: { removed: TRASHED } },
					[`throwaway ${round.path}`]: { decision: { go: true }, outcome: { removed: TRASHED } },
				}),
			],
			moves: [lot.worktree, round.path].sort(),
		})
	})

	it('a run killed between a throwaway’s removing line and its move → the next run decides it again and moves it', () => {
		const { lot, round } = landedLotWithRound()
		writeKilledRemoving({ lot, round })

		expect(
			prunedItemsOf({
				result: runLotPrune(lotPruneArgumentsOf({ lot, argv: [lot.name, '--yes'] })),
				lot: lot.name,
			})[`throwaway ${round.path}`],
		).toEqual({ decision: { go: true }, outcome: { removed: TRASHED } })
	})
})
