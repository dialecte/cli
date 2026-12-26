/**
 * `lot close` decides a lot's worktree on the one safe-to-delete answer (PRN-1 design, step 3): a commit only its HEAD
 * reflog holds, that reflog then cut or refused, keeps it. A damaged reflog names the file and the delete-anyway
 * command; a failed read names the verb that ran, `lot close` or `lot prune`.
 */
import { appendFileSync, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { failGitReadsOf } from '../../test/failing-git.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { LANDING_NOW } from '../../test/landing-lot.constants.ts'
import {
	addLandingLot,
	addOwnDeclaration,
	closeArgumentsOf,
	closeOutcomesOf,
	landingLotOf,
	writeLandedFact,
} from '../../test/landing-lot.ts'
import { commitDetached, landingHostOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import { CLOSED_FEATURE } from '../../test/lot-prune-workspace.constants.ts'
import {
	addCommittedFeatureLot,
	closedFeatureOf,
	closeFeatureArgumentsOf,
} from '../../test/lot-prune-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { decideCloseTargets } from '../lib/handover/close-handovers.ts'
import { closeTargetsOf, settleCloseTargets } from '../lib/handover/close-targets.ts'
import { listWorktrees } from '../lib/worktree/add-worktree.ts'
import { runLotClose } from './lot-close.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { RemovalBy } from '../lib/events/cards-log.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** How a case breaks the HEAD reflog, and the line the worktree is then kept with, `again` its verb's route. */
type BrokenReflog = {
	title: string
	breakReflog: (params: { lot: LandingLot; detached: string }) => (again: string) => string
}

/** The reflog line of the detached commit cut at 50 characters: git reads the reflog, without it. */
const DAMAGED: BrokenReflog = {
	title: 'a line of its HEAD reflog cut',
	breakReflog: ({ lot, detached }) => {
		const file = git({
			root: lot.worktree,
			args: ['rev-parse', '--path-format=absolute', '--git-path', 'logs/HEAD'],
		}).trim()
		const lines = readFileSync(file, 'utf8').split('\n')
		writeFileSync(
			file,
			lines.map((line) => (line.slice(41, 81) === detached ? line.slice(0, 50) : line)).join('\n'),
		)
		const main = realpathSync(lot.workspace.repository)
		return () =>
			`could not read the reflog of HEAD: 1 entr(ies) git did not list in ${file}; git reads it as valid, so a run again refuses again; to delete it anyway: cd ${main} && git worktree remove --force ${lot.worktree}`
	},
}

/** The read that finds the HEAD reflog's file refused. */
const FAILED: BrokenReflog = {
	title: 'the read of its HEAD reflog refused',
	breakReflog: ({ lot }) => {
		failGitReadsOf({ pattern: 'rev-parse --git-path logs/HEAD' })
		return (again) =>
			`could not read the reflog of HEAD: git rev-parse --git-path logs/HEAD in ${lot.worktree}; once git reads it again: ${again}`
	},
}

/** A commit made on a detached HEAD of the lot's worktree, its branch checked out again. */
function detachedCommitOf(lot: LandingLot): string {
	return commitDetached({
		worktree: lot.worktree,
		files: { 'src/detached.ts': 'export const detached = 1\n' },
		reattach: true,
	})
}

/** A store lot landed by a fast-forward on origin, its worktree clean, one commit left on a detached HEAD. */
function landedDetached(): { lot: LandingLot; detached: string } {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: lot.tip })
	return { lot, detached: detachedCommitOf(lot) }
}

/** A file git ignores written in the worktree. */
function ignoredFileIn(lot: LandingLot): void {
	appendFileSync(join(lot.workspace.repository, '.git', 'info', 'exclude'), 'secret.env\n')
	writeFileSync(join(lot.worktree, 'secret.env'), 'kept by nothing\n')
}

/** What `lot close`'s own rules decide for each lot, asked by the verb `by`, nothing moved. */
function decisionsOf(params: { lots: LandingLot[]; by: RemovalBy }) {
	const main = realpathSync(params.lots[0].workspace.repository)
	const settled = settleCloseTargets({
		main,
		targets: closeTargetsOf({
			main,
			names: params.lots.map((lot) => lot.name),
			worktrees: listWorktrees(main),
		}),
		host: landingHostOf({}).host,
		now: LANDING_NOW,
	})
	return decideCloseTargets({
		cwd: main,
		runFrom: main,
		settled,
		listProcesses: () => [],
		scratchRoots: [],
		by: params.by,
	})
}

describe('lot close: a damaged or unread HEAD reflog', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		['secret.env', ignoredFileIn],
		['.dialecte/lot.json', addOwnDeclaration],
	] as const)('damaged, and %s a forced removal deletes -> kept naming it', (file, arrange) => {
		const { lot, detached } = landedDetached()
		arrange(lot)
		DAMAGED.breakReflog({ lot, detached })
		const kept = `ignored files git worktree remove would delete: ${file}`

		expect(decisionsOf({ lots: [lot], by: 'lot-close' })).toEqual([{ kept, keepKind: 'files' }])
	})

	it.each([DAMAGED, FAILED])(
		'$title -> the worktree kept, routed to lot close, its folder still there',
		({ breakReflog }) => {
			const { lot, detached } = landedDetached()
			const lineOf = breakReflog({ lot, detached })
			const { host } = recordingHost()

			expect({
				outcome: closeOutcomesOf(runLotClose(closeArgumentsOf({ lot, names: [lot.name], host })))[0]
					?.kept,
				there: existsSync(lot.worktree),
			}).toEqual({ outcome: lineOf(`dialecte lot close ${lot.name}`), there: true })
		},
	)
})

describe(
	'lot close --feature: a damaged or unread HEAD reflog',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([DAMAGED, FAILED])(
			'$title -> the worktree kept, routed to lot close, never lot prune',
			({ breakReflog }) => {
				const lot = addCommittedFeatureLot({
					lot: landingLotOf(),
					name: '0002-repo-alpha',
					branch: 'feat/alpha',
					feature: CLOSED_FEATURE,
				})
				const lineOf = breakReflog({ lot, detached: detachedCommitOf(lot) })

				const run = closedFeatureOf(
					runLotClose(closeFeatureArgumentsOf({ lot, feature: CLOSED_FEATURE, scratchRoots: [] })),
				)

				expect(
					run.output?.lots
						.flatMap((one) => one.items)
						.filter((item) => item.item === 'worktree')
						.map((item) => item.decision),
				).toEqual([{ kept: lineOf(`dialecte lot close ${lot.name}`), keepKind: 'unread' }])
			},
		)
	},
)

describe('decideCloseTargets: the verb that ran', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('two targets of one run -> each kept line routes to that verb, for its own lot', () => {
		const { lot } = landedDetached()
		const second = addLandingLot({ lot, name: '0002-repo-y', branch: 'feat/y', from: lot.branch })
		mergeOnOrigin({ repository: lot.repository, how: 'fast-forward', branch: second.branch })
		writeLandedFact({ lot: second, tip: second.tip })
		detachedCommitOf(second)
		const lineOfFirst = FAILED.breakReflog({ lot, detached: '' })
		const lineOfSecond = FAILED.breakReflog({ lot: second, detached: '' })

		expect(decisionsOf({ lots: [lot, second], by: 'lot-prune' })).toEqual([
			{ kept: lineOfFirst(`dialecte lot prune ${lot.name}`), keepKind: 'unread' },
			{ kept: lineOfSecond(`dialecte lot prune ${second.name}`), keepKind: 'unread' },
		])
	})

	it.each([DAMAGED, FAILED])(
		'one lot target, $title -> its kept line carries the verb it got',
		({ breakReflog }) => {
			const { lot, detached } = landedDetached()
			const lineOf = breakReflog({ lot, detached })

			expect(decisionsOf({ lots: [lot], by: 'lot-prune' })).toEqual([
				{ kept: lineOf(`dialecte lot prune ${lot.name}`), keepKind: 'unread' },
			])
		},
	)

	it('one fixture decided by lot-close, then by lot-prune -> each verb, its own route', () => {
		const { lot, detached } = landedDetached()
		const lineOf = FAILED.breakReflog({ lot, detached })

		expect([
			decisionsOf({ lots: [lot], by: 'lot-close' }),
			decisionsOf({ lots: [lot], by: 'lot-prune' }),
		]).toEqual([
			[{ kept: lineOf(`dialecte lot close ${lot.name}`), keepKind: 'unread' }],
			[{ kept: lineOf(`dialecte lot prune ${lot.name}`), keepKind: 'unread' }],
		])
	})
})
