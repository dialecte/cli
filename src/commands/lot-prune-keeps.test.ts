/**
 * `lot prune` keeps of a lot's branch by its landing, each with its kind (the kept cases of the lot prune tests).
 * Real git.
 */

import {
	AFTER_LANDING_FILE,
	LANDING_LOT_FILE,
	LANDING_CHANGE_REQUEST_NUMBER,
	MAIN_EDIT_TEXT,
} from '../../test/landing-lot.constants.ts'
import {
	commitAfterLanding,
	landingLotOf,
	lotBranchTipOf,
	removeLotWorktree,
	staleLandedLotOf,
	writeLandedFact,
} from '../../test/landing-lot.ts'
import {
	editOnOrigin,
	landingHostOf,
	mergeOnOrigin,
	changeRequestOf,
} from '../../test/landing-repository.ts'
import {
	runRecordedRemovals,
	lotPruneArgumentsOf,
	prunedItemsOf,
	prunedLotOf,
} from '../../test/lot-prune-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { readLanded } from '../lib/landing/landed-record.ts'
import { runLotPrune } from './lot-prune.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('lot prune: a lot’s branch and its landing', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('P2: a recorded lot whose landed fact names a commit of main it never made → listed open (working), its branch kept', () => {
		const { lot } = staleLandedLotOf()
		const result = runLotPrune(lotPruneArgumentsOf({ lot, argv: [lot.name] }))

		expect({
			state: prunedLotOf({ result, lot: lot.name })?.state,
			branch: Object.keys(
				prunedItemsOf({ result, lot: lot.name })[`branch ${lot.branch}`]?.decision ?? {},
			),
			tip: lotBranchTipOf(lot),
		}).toEqual({ state: 'working', branch: ['kept', 'keepKind'], tip: lot.tip })
	})

	it('squash-merged, then one more commit another branch also holds, its worktree gone → the branch kept naming the work since its landing', () => {
		const lot = landingLotOf()
		mergeOnOrigin({ repository: lot.repository, how: 'squash' })
		writeLandedFact({ lot, tip: lot.tip })
		const after = commitAfterLanding({ lot, file: AFTER_LANDING_FILE })
		// held by another branch: deleting the lot's would lose nothing, its work since the landing is what keeps it
		git({ root: lot.workspace.repository, args: ['branch', 'keep-after', after] })
		removeLotWorktree(lot)

		expect(
			prunedItemsOf({
				result: runLotPrune(lotPruneArgumentsOf({ lot, argv: [lot.name] })),
				lot: lot.name,
			})[`branch ${lot.branch}`],
		).toEqual({
			decision: {
				kept: expect.stringContaining(`made since its landing: ${after.slice(0, 12)}`),
				keepKind: 'unlanded',
			},
		})
	})

	it('a squash main later edited, a host answering merged → --yes records landed.json by the host; the next run, once git’s background removal finished, deletes the branch', () => {
		const lot = landingLotOf()
		mergeOnOrigin({ repository: lot.repository, how: 'squash' })
		editOnOrigin({ repository: lot.repository, files: { [LANDING_LOT_FILE]: MAIN_EDIT_TEXT } })
		const host = landingHostOf({
			byBranch: {
				[lot.branch]: changeRequestOf({
					number: LANDING_CHANGE_REQUEST_NUMBER,
					state: 'merged',
					head: lot.tip,
				}),
			},
		}).host
		const { spawner, calls } = createRecordingSpawner()

		expect(
			((result: CommandResult) => ({
				exitCode: result.exitCode,
				landed: readLanded({ lotFolder: lot.lotFolder }),
			}))(
				runLotPrune(
					lotPruneArgumentsOf({
						lot,
						argv: [lot.name, '--yes'],
						host,
						spawner,
					}),
				),
			),
		).toEqual({ exitCode: 0, landed: expect.objectContaining({ how: 'host', tip: lot.tip }) })
		runRecordedRemovals(calls)
		expect(
			prunedItemsOf({
				result: runLotPrune(lotPruneArgumentsOf({ lot, argv: [lot.name, '--yes'], host })),
				lot: lot.name,
			})[`branch ${lot.branch}`],
		).toEqual({ decision: { go: true }, outcome: { removed: 'deleted' } })
	})
})
