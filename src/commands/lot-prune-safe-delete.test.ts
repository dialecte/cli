/**
 * `lot prune --yes` decides on one safe-to-delete answer (PRN-1 design, steps 2 to 5): a damaged or unread reflog
 * keeps the item with the route of the verb that ran; a commit the rebase at land replaced is no loss.
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { failGitReadsOf } from '../../test/failing-git.ts'
import { LANDING_NOW } from '../../test/landing-lot.constants.ts'
import {
	landingLotOf,
	lotBranchTipOf,
	removeLotWorktree,
	writeLandedFact,
} from '../../test/landing-lot.ts'
import { ORIGIN_MAIN } from '../../test/landing-repository.constants.ts'
import {
	commitDetached,
	commitIn,
	commitThenReset,
	editOnOrigin,
	landingHostOf,
	mergeOnOrigin,
	rebaseOnto,
} from '../../test/landing-repository.ts'
import { lotPruneArgumentsOf, prunedItemsOf } from '../../test/lot-prune-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { LOT_DEFINITION } from '../lib/command-map/definitions/lot.constants.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { closeHandovers } from '../lib/handover/close-handovers.ts'
import { closeTargetsOf, settleCloseTargets } from '../lib/handover/close-targets.ts'
import { listWorktrees } from '../lib/worktree/add-worktree.ts'
import { runLotPrune } from './lot-prune.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { KeepKind } from '../lib/cleanup/keep.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The reflog line whose new id is `newId`, cut at 50 characters. */
function cutReflogLine(params: { file: string; newId: string }): void {
	const lines = readFileSync(params.file, 'utf8').split('\n')
	const cut = lines.map((line) => (line.slice(41, 81) === params.newId ? line.slice(0, 50) : line))
	writeFileSync(params.file, cut.join('\n'))
}

/** A file whose last line the lot changes while main adds lines above it. */
const SHIFTED_FILE = 'src/shifted.ts'
const SHIFTED_TEXT = 'l1\nl2\nl3\nl4\nl5\n'

/** `lot prune <lot> --yes`: the exit code, the lot's branch item and its branch's tip after the run. */
function prunedBranchOf(lot: LandingLot) {
	const result = runLotPrune(lotPruneArgumentsOf({ lot, argv: [lot.name, '--yes'] }))
	return {
		exitCode: result.exitCode,
		item: prunedItemsOf({ result, lot: lot.name })[`branch ${lot.branch}`],
		tip: lotBranchTipOf(lot),
	}
}

/** A store lot landed by a fast-forward on origin, its landed fact written, a commit then made and reset away. */
function landedThenDropped(): { lot: LandingLot; dropped: string } {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: lot.tip })
	const dropped = commitThenReset({
		worktree: lot.worktree,
		files: { 'src/dropped.ts': 'export const dropped = 1\n' },
	})
	removeLotWorktree(lot)
	return { lot, dropped }
}

/** The branch kept with `reason`, its tip untouched. */
function keptWith(params: { lot: LandingLot; reason: string; keepKind: KeepKind }) {
	return {
		exitCode: 0,
		item: {
			decision: { kept: params.reason, keepKind: params.keepKind },
			outcome: { kept: params.reason, keepKind: params.keepKind },
		},
		tip: params.lot.tip,
	}
}

describe('lot prune --yes: one safe-to-delete answer', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a line of the branch reflog cut -> the branch kept, naming the file and the delete-anyway command', () => {
		const { lot, dropped } = landedThenDropped()
		const main = realpathSync(lot.workspace.repository)
		const file = join(main, '.git', 'logs', 'refs', 'heads', lot.branch)
		cutReflogLine({ file, newId: dropped })

		expect(prunedBranchOf(lot)).toEqual(
			keptWith({
				lot,
				reason: `could not read the reflog of refs/heads/${lot.branch}: 1 entr(ies) git did not list in ${file}; git reads it as valid, so a run again refuses again; to delete it anyway: cd ${main} && git branch -D ${lot.branch}`,
				keepKind: 'unread',
			}),
		)
	})

	it('a commit the rebase at land moved to other lines -> no loss: the branch deleted', () => {
		const lot = landingLotOf()
		const { repository } = lot
		commitIn({
			root: lot.worktree,
			files: { [SHIFTED_FILE]: SHIFTED_TEXT },
			message: 'feat(x): five lines',
		})
		mergeOnOrigin({ repository, how: 'fast-forward' })
		commitIn({
			root: lot.worktree,
			files: { [SHIFTED_FILE]: SHIFTED_TEXT.replace('l5', 'L5') },
			message: 'feat(x): the last line',
		})
		editOnOrigin({ repository, files: { [SHIFTED_FILE]: `n1\nn2\nn3\nn4\nn5\n${SHIFTED_TEXT}` } })
		const rebased = rebaseOnto({ worktree: lot.worktree, onto: ORIGIN_MAIN })
		mergeOnOrigin({ repository, how: 'fast-forward' })
		writeLandedFact({ lot, tip: rebased })
		removeLotWorktree(lot)

		expect(prunedBranchOf(lot)).toEqual({
			exitCode: 0,
			item: { decision: { go: true }, outcome: { removed: 'deleted' } },
			tip: undefined,
		})
	})

	it('a commit made after the land, only in the reflog -> the branch kept, naming it', () => {
		const { lot, dropped } = landedThenDropped()

		expect(prunedBranchOf(lot)).toEqual(
			keptWith({
				lot,
				reason: `1 commit(s) its removal would lose: ${dropped.slice(0, SHORT_SHA_LENGTH)}`,
				keepKind: 'lostWork',
			}),
		)
	})
})

/**
 * A landed lot's clean worktree with one commit left on a detached HEAD, its branch checked out again: the lot, the
 * commit and the worktree's HEAD reflog file.
 */
function landedDetached(): { lot: LandingLot; detached: string; file: string } {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: lot.tip })
	const detached = commitDetached({
		worktree: lot.worktree,
		files: { 'src/detached.ts': 'export const detached = 1\n' },
		reattach: true,
	})
	const file = git({
		root: lot.worktree,
		args: ['rev-parse', '--path-format=absolute', '--git-path', 'logs/HEAD'],
	}).trim()
	return { lot, detached, file }
}

/** The lot closed as `lot prune` closes it: its target settled, then `closeHandovers` by `lot-prune`. */
function closedByPrune(lot: LandingLot) {
	const main = realpathSync(lot.workspace.repository)
	const settled = settleCloseTargets({
		main,
		targets: closeTargetsOf({ main, names: [lot.name], worktrees: listWorktrees(main) }),
		host: landingHostOf({}).host,
		now: LANDING_NOW,
	})
	return closeHandovers({
		cwd: main,
		runFrom: main,
		settled,
		now: LANDING_NOW,
		spawner: createRecordingSpawner().spawner,
		listProcesses: () => [],
		scratchRoots: [],
		by: 'lot-prune',
	}).map((result) => result.outcome)
}

describe(
	'closeHandovers by lot-prune: a settled lot target',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a line of its HEAD reflog cut -> the worktree kept, naming the file and delete-anyway', () => {
			const { lot, detached, file } = landedDetached()
			cutReflogLine({ file, newId: detached })
			const main = realpathSync(lot.workspace.repository)

			expect(closedByPrune(lot)).toEqual([
				expect.objectContaining({
					kept: `could not read the reflog of HEAD: 1 entr(ies) git did not list in ${file}; git reads it as valid, so a run again refuses again; to delete it anyway: cd ${main} && git worktree remove --force ${lot.worktree}`,
				}),
			])
		})

		it('the read of its HEAD reflog refused -> the worktree kept, routed to lot prune', () => {
			const { lot } = landedDetached()
			failGitReadsOf({ pattern: 'rev-parse --git-path logs/HEAD' })

			expect(closedByPrune(lot)).toEqual([
				expect.objectContaining({
					kept: `could not read the reflog of HEAD: git rev-parse --git-path logs/HEAD in ${lot.worktree}; once git reads it again: dialecte lot prune ${lot.name}`,
				}),
			])
		})
	},
)

const UNREAD_KEPT =
	'or the git read it rests on fails or reads damaged data (named, with its route)'

describe('lot help: what an unread read keeps', () => {
	it.each([
		{ start: 'prune - ', says: [UNREAD_KEPT, 'no loss'] },
		{ start: 'close - closes', says: [UNREAD_KEPT] },
		{ start: 'close - --feature ', says: [UNREAD_KEPT] },
	])('the "$start" note -> $says', ({ start, says }) => {
		const note = LOT_DEFINITION.entry.notes?.find((one) => one.startsWith(start))

		expect(says.filter((clause) => !note?.includes(clause))).toEqual([])
	})
})
