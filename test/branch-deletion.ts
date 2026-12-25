/**
 * A lot's branch deleted as a prune or plumbing deletes it, and the squash-landed lot with a recorded throwaway whose
 * fix only the deleted tip holds. The caller restores the environment (`vi.unstubAllEnvs`).
 */
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

import { writeRemoved, writeRemoving } from '../src/lib/events/cards-log.ts'
import { LANDING_NOW } from './landing-lot.constants.ts'
import { cardsLogOf, landingLotOf, removeLotWorktree, writeLandedFact } from './landing-lot.ts'
import { commitIn, editOnOrigin, headOf, mergeOnOrigin, rebaseOnto } from './landing-repository.ts'
import { recordedRoundOf } from './lot-prune-workspace.ts'
import { git, writeFiles } from './scratch-repository.ts'

import type { LandingLot } from './landing-lot.types.ts'

/** Both `cards.log` lines of a prune's deletion of the lot's branch, the `removing` one naming `recorded`. */
export function recordBranchDeletion(params: { lot: LandingLot; recorded: string }): void {
	const { lot, recorded } = params
	const file = cardsLogOf(lot)
	mkdirSync(dirname(file), { recursive: true })
	writeRemoving({
		file,
		line: {
			id: 'rm-branch',
			at: LANDING_NOW.toISOString(),
			lot: lot.name,
			item: 'branch',
			path: lot.workspace.repository,
			branch: lot.branch,
			tip: recorded,
			records: null,
			by: 'lot-prune',
		},
	})
	writeRemoved({
		file,
		line: { id: 'rm-branch', at: LANDING_NOW.toISOString(), outcome: 'deleted' },
	})
}

/** A branch deleted under whatever still checks it out, as only plumbing does. */
export function deleteRefOf(params: { lot: LandingLot; branch: string }): void {
	git({
		root: params.lot.workspace.repository,
		args: ['update-ref', '-d', `refs/heads/${params.branch}`],
	})
}

/** The lot's branch deleted as a prune deletes it: its worktree gone, the removal recorded. */
export function deleteBranchAsPruned(params: { lot: LandingLot; recorded: string }): void {
	removeLotWorktree(params.lot)
	deleteRefOf({ lot: params.lot, branch: params.lot.branch })
	recordBranchDeletion(params)
}

/**
 * A lot with a recorded round throwaway, its landed fact written, then a fix committed on its branch and copied into
 * the throwaway, the branch squash-merged and main edited after it.
 */
export function squashLandedLotOf(scenario: {
	/** What main squash-merges: the lot's branch with its last fix, or without it. */
	landsFix: boolean
	/** Whether the lot's branch is deleted, its removal recorded in `cards.log`. */
	deletesBranch: boolean
	/** The tip the `removing` line records: the deleted branch's, or a commit git no longer holds. */
	recordedTip: 'deleted' | 'gone'
}): {
	lot: LandingLot
	fixTip: string
	/** The tip the `removing` line records. */
	recorded: string
	/** The file whose fix only the deleted tip holds. */
	sharedFile: string
	/** The recorded throwaway's real path. */
	throwaway: string
	/** Main as it was before the squash merge: it holds none of the fix. */
	beforeMerge: string
} {
	const sharedFile = 'src/shared.ts'
	/** The shared file with its first and last lines given. */
	function shared(first: string, last: string): Record<string, string> {
		return { [sharedFile]: [first, 'two', 'three', 'four', 'five', last, ''].join('\n') }
	}
	const fixed = shared('fixed', 'six')
	const lot = landingLotOf()
	editOnOrigin({ repository: lot.repository, files: shared('one', 'six') })
	rebaseOnto({ worktree: lot.worktree, onto: 'origin/main' })
	const round = recordedRoundOf({ lot, round: 1, changed: { 'src/x.ts': 'export const x = 11\n' } })
	const landedTip = headOf(lot.worktree)
	writeLandedFact({ lot, tip: landedTip })
	const fixTip = commitIn({ root: lot.worktree, files: fixed, message: 'fix: after the round' })
	writeFiles({ root: round.path, files: fixed })
	if (!scenario.landsFix) git({ root: lot.worktree, args: ['reset', '-q', '--hard', landedTip] })
	const beforeMerge = git({ root: lot.worktree, args: ['rev-parse', 'origin/main'] }).trim()
	mergeOnOrigin({ repository: lot.repository, how: 'squash' })
	editOnOrigin({
		repository: lot.repository,
		files: scenario.landsFix
			? shared('fixed', 'main')
			: { 'src/main.ts': 'export const main = 1\n' },
	})
	if (!scenario.landsFix) git({ root: lot.worktree, args: ['reset', '-q', '--hard', fixTip] })
	const recorded = scenario.recordedTip === 'gone' ? 'f'.repeat(40) : fixTip
	if (scenario.deletesBranch) deleteBranchAsPruned({ lot, recorded })
	return { lot, fixTip, recorded, sharedFile, throwaway: round.path, beforeMerge }
}
