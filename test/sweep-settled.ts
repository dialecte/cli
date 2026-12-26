/**
 * The fixtures of the sweep cases: landed lots of a scratch store, and one sweep of it from its main checkout with its
 * removals recorded and not run.
 */

import { sweepOf } from '../src/lib/cleanup/sweep-settled.ts'
import { landingLotOf, writeLandedFact } from './landing-lot.ts'
import { headOf, mergeOnOrigin } from './landing-repository.ts'
import { recordedRoundOf } from './lot-prune-workspace.ts'
import { createRecordingSpawner } from './worktree-pool.ts'

import type { SweepResult, SweepRun } from '../src/lib/cleanup/sweep-settled.types.ts'
import type { HostAdapter } from '../src/lib/host/host.types.ts'
import type { ProcessFolder } from '../src/lib/worktree/worktree.types.ts'
import type { LandingLot } from './landing-lot.types.ts'

/** One sweep of the lot's store from its main checkout. */
export function sweep(params: {
	lot: LandingLot
	now: Date
	host: HostAdapter | undefined
	processes: ProcessFolder[]
	deadline: number
}): SweepResult {
	const { lot, processes } = params
	return sweepOf({
		store: lot.workspace.store,
		repository: lot.workspace.repository,
		named: [],
		deadline: params.deadline,
		now: params.now,
		host: params.host,
		runFrom: lot.workspace.repository,
		spawner: createRecordingSpawner().spawner,
		listProcesses: function listed() {
			return processes
		},
		scratchRoots: [],
	})
}

/** The run of a sweep that was not skipped. */
export function runOf(result: SweepResult): SweepRun {
	if ('skipped' in result) throw new Error(result.skipped)
	return result
}

/** `landedLotOf` with a recorded round throwaway made before the merge. */
export function landedRoundLotOf(): { lot: LandingLot; throwaway: string } {
	const lot = landingLotOf()
	const round = recordedRoundOf({ lot, round: 1, changed: { 'src/x.ts': 'export const x = 11\n' } })
	const tip = headOf(lot.worktree)
	mergeOnOrigin({ repository: lot.repository, how: 'squash' })
	writeLandedFact({ lot, tip })
	return { lot, throwaway: round.path }
}
