/**
 * The throwaway of a squash-landed lot whose branch was deleted, re-proved at `lot prune --yes`: the deleted tip holds
 * its versions only while main holds that tip, read again at each move. A worktree whose branch is gone (no removal made
 * it: `update-ref -d` by hand) is kept, named, before any read that throws on it.
 */
import { existsSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import {
	deleteRefOf,
	recordBranchDeletion,
	squashLandedLotOf,
} from '../../../test/branch-deletion.ts'
import { failGitReadsOf } from '../../../test/failing-git.ts'
import {
	closeArgumentsOf,
	closeOutcomesOf,
	landingLotOf,
	writeLandedFact,
} from '../../../test/landing-lot.ts'
import { landingHostOf } from '../../../test/landing-repository.ts'
import {
	lotPruneArgumentsOf,
	prunedItemsOf,
	recordedRoundOf,
} from '../../../test/lot-prune-workspace.ts'
import { git } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { runLotClose } from '../../commands/lot-close.ts'
import { runLotPrune } from '../../commands/lot-prune.ts'
import { GIT_PROBE_READ } from '../git.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { ACT_TEXTS } from './act-lot-prune.constants.ts'
import { BRANCH_GONE_TEXTS } from './throwaway-proof.constants.ts'
import { proveThrowaway } from './throwaway-proof.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ROUND_CHANGE = { 'src/x.ts': 'export const x = 11\n' }

type Arranged = ReturnType<typeof squashLandedLotOf>

/** `lot prune --yes` of the squash-landed lot: the throwaway's item, and where its move took it. */
function actedThrowawayOf(params: {
	arranged: Arranged
	/** Run once the plan is made. */
	planned: (arranged: Arranged) => void
	/** Run once the throwaway is in the trash, before its second proof. */
	moved: (arranged: Arranged) => void
}): { item: ReturnType<typeof prunedItemsOf>[string]; trashed: string[] } {
	const { arranged } = params
	const { lot } = arranged
	const trashed: string[] = []
	const result = runLotPrune(
		lotPruneArgumentsOf({
			lot,
			argv: [lot.name, '--yes'],
			onPlanned: function changeSinceThePlan() {
				params.planned(arranged)
			},
			afterThrowawayMove: function changeSinceTheMove(path) {
				trashed.push(path)
				params.moved(arranged)
			},
		}),
	)
	return {
		item: prunedItemsOf({ result, lot: lot.name })[`throwaway ${arranged.throwaway}`],
		trashed,
	}
}

/** Main back to where it was before the squash merge. */
function mainLosesTheFix({ lot, beforeMerge }: Arranged): void {
	git({
		root: lot.workspace.repository,
		args: ['update-ref', 'refs/remotes/origin/main', beforeMerge],
	})
}

/** The keep of a throwaway whose fix no holder has. */
function differsText({ sharedFile }: Arranged): string {
	return `round-1 differs: 1 path(s), first: ${sharedFile}`
}

type MoveCase = {
	title: string
	planned: (arranged: Arranged) => void
	moved: (arranged: Arranged) => void
	outcome: (acted: { arranged: Arranged; trashed: string[] }) => Record<string, unknown>
	stays: boolean
}

const MOVE_CASES: MoveCase[] = [
	{
		title: 'recorded tip on main at the move → the throwaway removed',
		planned: function nothing() {},
		moved: function nothing() {},
		outcome: function removed({ trashed }) {
			return { removed: trashed[0] }
		},
		stays: false,
	},
	{
		title: 'recorded tip not on main → no holder, the throwaway kept, naming its paths',
		planned: mainLosesTheFix,
		moved: function nothing() {},
		outcome: function kept({ arranged }) {
			return { kept: differsText(arranged), keepKind: 'files' }
		},
		stays: true,
	},
	{
		title: 'recorded tip off main once it is in the trash → left there, naming its paths',
		planned: function nothing() {},
		moved: mainLosesTheFix,
		outcome: function leftInTrash({ arranged, trashed }) {
			return {
				kept: fillMessage({
					template: ACT_TEXTS.leftInTrash,
					values: { reason: differsText(arranged), trashed: trashed[0] },
				}),
				keepKind: 'leftInTrash',
			}
		},
		stays: false,
	},
]

describe('the act on a deleted branch', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(MOVE_CASES)('`reprove`, $title', ({ planned, moved, outcome, stays }) => {
		const arranged = squashLandedLotOf({
			landsFix: true,
			deletesBranch: true,
			recordedTip: 'deleted',
		})

		const acted = actedThrowawayOf({ arranged, planned, moved })

		expect({ item: acted.item, stays: existsSync(arranged.throwaway) }).toEqual({
			item: { decision: { go: true }, outcome: outcome({ arranged, trashed: acted.trashed }) },
			stays,
		})
	})
})

function branchGoneText(params: { branch: string; worktree: string; tip: string }): string {
	const { branch, worktree, tip } = params
	return `branch ${branch} is gone from ${worktree}: restore it (git update-ref refs/heads/${branch} ${tip} "", create-only) or remove the worktree by hand; the cli keeps it`
}

function reflogTipOf(worktree: string): string {
	return `the last tip in .git/worktrees/${basename(worktree)}/logs/HEAD`
}

type GoneCloseCase = {
	title: string
	/** What `cards.log` holds of the branch's deletion. */
	records: (lot: LandingLot) => void
	tip: (lot: LandingLot) => string
}

const GONE_CLOSE_CASES: GoneCloseCase[] = [
	{
		title: 'its deletion recorded → the restore names that tip',
		records: function theTip(lot) {
			recordBranchDeletion({ lot, recorded: lot.tip })
		},
		tip: function recordedTipOf(lot) {
			return lot.tip
		},
	},
	{
		title: 'no deletion recorded → the restore names the reflog',
		records: function nothing() {},
		tip: function reflogOf(lot) {
			return reflogTipOf(lot.worktree)
		},
	},
]

describe('lot close of a worktree whose branch is gone', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(GONE_CLOSE_CASES)('`whyKeep`, $title, the worktree kept', ({ records, tip }) => {
		const lot = landingLotOf()
		writeLandedFact({ lot, tip: lot.tip })
		deleteRefOf({ lot, branch: lot.branch })
		records(lot)

		const result = runLotClose(
			closeArgumentsOf({ lot, names: [lot.name], host: landingHostOf({}).host }),
		)

		expect({
			outcomes: closeOutcomesOf(result).map(({ closed, kept }) => ({ closed, kept })),
			stays: existsSync(lot.worktree),
		}).toEqual({
			outcomes: [
				{
					closed: false,
					kept: branchGoneText({ branch: lot.branch, worktree: lot.worktree, tip: tip(lot) }),
				},
			],
			stays: true,
		})
	})
})

type GoneProofCase = { title: string; before: (round: { path: string; branch: string }) => void }

const GONE_PROOF_CASES: GoneProofCase[] = [
	{ title: 'kept, naming the branch', before: function nothing() {} },
	{
		title: 'a tag of its name left → still kept, a tag being no branch',
		before: function tagTheTip({ path, branch }) {
			git({ root: path, args: ['tag', branch] })
		},
	},
]

describe('the proof of a throwaway whose branch is gone', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(GONE_PROOF_CASES)('`proveThrowaway`, $title', ({ before }) => {
		const lot = landingLotOf()
		const round = recordedRoundOf({ lot, round: 1, changed: ROUND_CHANGE })
		// every change staged and held elsewhere: only the branch-gone keep stands before the HEAD reflog's read
		git({ root: round.path, args: ['add', '-A'] })
		before(round)
		deleteRefOf({ lot, branch: round.branch })

		expect(
			proveThrowaway({
				main: lot.workspace.repository,
				throwaway: round.path,
				branch: round.branch,
				lotFolder: lot.lotFolder,
				round: 1,
				holders: [`refs/heads/${lot.branch}`, 'refs/heads/main'],
				landedTips: [],
				by: 'lot-prune',
			}),
		).toEqual({
			goes: false,
			keepKind: 'branch',
			kept: branchGoneText({
				branch: round.branch,
				worktree: round.path,
				tip: reflogTipOf(round.path),
			}),
		})
	})
})

/** A folder that holds no git folder: a worktree whose link names it cannot be read. */
const NOWHERE = '/nowhere/worktrees/x'

/** The keep of a worktree whose branch probe git refuses: the read named in the cli's words, never git's. */
function unreadBranchText(worktree: string): string {
	const values = { args: 'symbolic-ref --quiet HEAD', root: worktree }
	const reason = fillMessage({ template: GIT_PROBE_READ, values })
	return fillMessage({ template: BRANCH_GONE_TEXTS.unread, values: { worktree, reason } })
}

/** The proof of a lot's round throwaway standing at `path`. */
function proofAt(params: { lot: LandingLot; path: string; branch: string }) {
	const { lot, path, branch } = params
	return proveThrowaway({
		main: lot.workspace.repository,
		throwaway: path,
		branch,
		lotFolder: lot.lotFolder,
		round: 1,
		holders: [`refs/heads/${lot.branch}`, 'refs/heads/main'],
		landedTips: [],
		by: 'lot-prune',
	})
}

describe('a worktree whose branch cannot be read', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('`whyKeep`, the branch probe refused → the worktree kept, the failed read named', () => {
		const lot = landingLotOf()
		writeLandedFact({ lot, tip: lot.tip })
		writeFileSync(join(lot.worktree, '.git'), `gitdir: ${NOWHERE}\n`)

		const result = runLotClose(
			closeArgumentsOf({ lot, names: [lot.name], host: landingHostOf({}).host }),
		)

		expect({
			kept: closeOutcomesOf(result).map((outcome) => outcome.kept),
			stays: existsSync(lot.worktree),
		}).toEqual({ kept: [unreadBranchText(lot.worktree)], stays: true })
	})

	it('`proveThrowaway`, the branch probe refused → kept, the read named, never as a detached HEAD', () => {
		const lot = landingLotOf()
		const { path, branch } = recordedRoundOf({ lot, round: 1, changed: ROUND_CHANGE })
		writeFileSync(join(path, '.git'), `gitdir: ${NOWHERE}\n`)

		expect(proofAt({ lot, path, branch })).toEqual({
			goes: false,
			keepKind: 'unread',
			kept: unreadBranchText(path),
		})
	})

	it('`proveThrowaway`, the read of the branch ref refused → kept, the read named', () => {
		const lot = landingLotOf()
		const { path, branch } = recordedRoundOf({ lot, round: 1, changed: ROUND_CHANGE })
		const args = `rev-parse --verify --quiet refs/heads/${branch}`
		failGitReadsOf({ pattern: args })
		const reason = fillMessage({ template: GIT_PROBE_READ, values: { args, root: path } })
		const kept = fillMessage({
			template: BRANCH_GONE_TEXTS.unread,
			values: { worktree: path, reason },
		})

		expect(proofAt({ lot, path, branch })).toEqual({ goes: false, keepKind: 'unread', kept })
	})

	it('`proveThrowaway`, a moved throwaway whose branch is gone → the reflog named by its git folder', () => {
		const lot = landingLotOf()
		const { path, branch } = recordedRoundOf({ lot, round: 1, changed: ROUND_CHANGE })
		const target = join(dirname(path), 'moved')
		git({ root: lot.workspace.repository, args: ['worktree', 'move', path, target] })
		const moved = realpathSync(target)
		deleteRefOf({ lot, branch })

		expect(proofAt({ lot, path: moved, branch })).toEqual({
			goes: false,
			keepKind: 'branch',
			// git keeps the folder it made the worktree with
			kept: branchGoneText({ branch, worktree: moved, tip: reflogTipOf(path) }),
		})
	})
})
