/**
 * `worktree prune` removes only on the one safe-to-delete answer (PRN-1 design, step 5): a damaged or unread reflog
 * keeps the branch or the worktree, routed to `worktree prune`, and its help says so. No forced removal is printed
 * over files the line does not name, and `lot prune`'s delete-anyway command names the damaged branch only.
 */
import { appendFileSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

import { failGitReadsOf } from '../../test/failing-git.ts'
import {
	addLandingLot,
	landingLotOf,
	removeLotWorktree,
	writeLandedFact,
} from '../../test/landing-lot.ts'
import {
	commitDetached,
	commitThenReset,
	landingRepositoryOf,
	mergeOnOrigin,
} from '../../test/landing-repository.ts'
import { lotPruneArgumentsOf, prunedItemsOf } from '../../test/lot-prune-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { WORKTREE_DEFINITION } from '../lib/command-map/definitions/worktree.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { GONE_WORKTREE_HELD } from '../lib/worktree/worktree.constants.ts'
import { runLotPrune } from './lot-prune.ts'
import { runWorktreePrune } from './worktree.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingRepository } from '../../test/landing-repository.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/**
 * A branch merged on origin by a fast-forward, a commit then made on it and reset away (its reflogs alone hold it): the
 * repository and that commit.
 */
function mergedThenDropped(): { repository: LandingRepository; dropped: string } {
	const repository = landingRepositoryOf()
	mergeOnOrigin({ repository, how: 'fast-forward' })
	const dropped = commitThenReset({
		worktree: repository.worktree,
		files: { 'src/dropped.ts': 'export const dropped = 1\n' },
	})
	return { repository, dropped }
}

/** The line of the reflog `file` whose new id is `newId`, cut at 50 characters. */
function cutReflogLine(params: { file: string; newId: string }): void {
	const lines = readFileSync(params.file, 'utf8').split('\n')
	const cut = lines.map((line) => (line.slice(41, 81) === params.newId ? line.slice(0, 50) : line))
	writeFileSync(params.file, cut.join('\n'))
}

/** The items of one kind of the repository's `worktree prune --json` plan. */
async function plannedItemsOf(params: { repository: LandingRepository; kind: string }) {
	const workspace = dirname(params.repository.root)
	const result = await runWorktreePrune({
		argv: ['--root', workspace, '--json'],
		cwd: workspace,
		scratchRoot: temporaryFolder('dialecte-scratch-root-'),
		isTerminal: false,
		confirm: async function never() {
			return false
		},
	})
	const plan = JSON.parse(result.output) as {
		repositories: { items: { kind: string; name: string; kept?: string; command?: string }[] }[]
	}
	return plan.repositories
		.flatMap((repository) => repository.items)
		.filter((item) => item.kind === params.kind)
}

/** A reflog to break, and the line the item is kept with. */
type Break = { apply: () => void; line: string }

/** The two ways a reflog is unread: a damaged line (no route but a delete anyway), a refused read (read again). */
function breaksOf(params: {
	root: string
	ref: string
	logs: string
	newId: string
	anyway: string
}): Record<'damaged' | 'refused', Break> {
	const { root, ref, logs, newId, anyway } = params
	const read = `could not read the reflog of ${ref}`
	// git's own path resolved against the root, as the reader spells it (relative in a main checkout)
	const file = resolve(root, git({ root, args: ['rev-parse', '--git-path', logs] }).trim())
	return {
		damaged: {
			apply: () => cutReflogLine({ file, newId }),
			line: `${read}: 1 entr(ies) git did not list in ${file}; git reads it as valid, so a run again refuses again; to delete it anyway: ${anyway}`,
		},
		refused: {
			apply: () => failGitReadsOf({ pattern: `rev-parse --git-path ${logs}` }),
			line: `${read}: git rev-parse --git-path ${logs} in ${root}; once git reads it again: dialecte worktree prune`,
		},
	}
}

const KINDS = ['damaged', 'refused'] as const

describe('worktree prune: a damaged or unread reflog', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(KINDS)(
		'a merged branch, its reflog %s -> the branch kept, routed, no git branch -d',
		async (kind) => {
			const { repository, dropped } = mergedThenDropped()
			const { root, branch, worktree } = repository
			git({ root, args: ['worktree', 'remove', '--force', worktree] })
			const broken = breaksOf({
				root,
				ref: `refs/heads/${branch}`,
				logs: `logs/refs/heads/${branch}`,
				newId: dropped,
				anyway: `cd ${root} && git branch -D ${branch}`,
			})[kind]
			broken.apply()

			const items = await plannedItemsOf({ repository, kind: 'branch' })

			expect(items).toEqual([
				{ kind: 'branch', name: branch, kept: broken.line, keepKind: 'unread' },
			])
		},
	)

	it.each(KINDS)(
		'a merged worktree, its HEAD reflog %s -> the worktree kept, routed to worktree prune',
		async (kind) => {
			const { repository, dropped } = mergedThenDropped()
			// spelled as the plan spells them: its own `cd` is not realpathed either
			const { root, branch, worktree } = repository
			const broken = breaksOf({
				root: worktree,
				ref: 'HEAD',
				logs: 'logs/HEAD',
				newId: dropped,
				anyway: `cd ${root} && git worktree remove --force ${worktree}`,
			})[kind]
			broken.apply()

			const items = await plannedItemsOf({ repository, kind: 'worktree' })

			expect(items.map((item) => [basename(item.name), item.kept, item.command])).toEqual([
				[basename(worktree), `${branch}: ${broken.line}`, undefined],
			])
		},
	)
})

describe(
	'a damaged reflog beside what it does not concern',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('an ignored file in the worktree -> kept naming it, no forced removal printed', async () => {
			const { repository, dropped } = mergedThenDropped()
			const { root, branch, worktree } = repository
			appendFileSync(join(root, '.git', 'info', 'exclude'), 'secret.env\n')
			writeFileSync(join(worktree, 'secret.env'), 'kept by nothing\n')
			breaksOf({
				root: worktree,
				ref: 'HEAD',
				logs: 'logs/HEAD',
				newId: dropped,
				anyway: '',
			}).damaged.apply()

			const items = await plannedItemsOf({ repository, kind: 'worktree' })

			expect(items.map((item) => item.kept)).toEqual([
				`${branch}: ignored files git worktree remove would delete: secret.env`,
			])
		})

		it('lot prune, one lot’s branch reflog cut -> another lot’s line deletes the damaged branch, not its own', () => {
			const lot = landingLotOf()
			mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
			writeLandedFact({ lot, tip: lot.tip })
			const second = addLandingLot({ lot, name: '0002-repo-y', branch: 'feat/y', from: lot.branch })
			mergeOnOrigin({ repository: lot.repository, how: 'fast-forward', branch: second.branch })
			writeLandedFact({ lot: second, tip: second.tip })
			const files = { 'src/dropped.ts': 'export const dropped = 1\n' }
			const dropped = commitThenReset({ worktree: lot.worktree, files })
			removeLotWorktree(lot)
			removeLotWorktree(second)
			const main = realpathSync(lot.workspace.repository)
			const file = join(main, '.git', 'logs', 'refs', 'heads', lot.branch)
			cutReflogLine({ file, newId: dropped })

			const argv = [lot.name, second.name, '--yes']
			const result = runLotPrune(lotPruneArgumentsOf({ lot, argv }))

			const kept = `could not read the reflog of refs/heads/${lot.branch}: 1 entr(ies) git did not list in ${file}; git reads it as valid, so a run again refuses again; to delete it anyway: cd ${main} && git branch -D ${lot.branch}`
			const items = prunedItemsOf({ result, lot: second.name })
			expect(items[`branch ${second.branch}`]?.decision).toEqual({ kept, keepKind: 'unread' })
		})
	},
)

describe('a kept worktree without its .git file', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('beside one whose folder is gone -> no git worktree prune offered, it would unregister both', async () => {
		const repository = landingRepositoryOf()
		const { root, worktree } = repository
		mergeOnOrigin({ repository, how: 'fast-forward' })
		const gone = join(dirname(root), 'gone')
		git({ root, args: ['worktree', 'add', '-q', '-b', 'gone', gone, 'main'] })
		commitDetached({ worktree, files: { 'src/stray.ts': 'export {}\n' }, reattach: true })
		rmSync(join(worktree, '.git'))
		rmSync(gone, { recursive: true })

		const items = await plannedItemsOf({ repository, kind: 'worktree' })

		const held = fillMessage({ template: GONE_WORKTREE_HELD, values: { worktrees: worktree } })
		expect(
			Object.fromEntries(items.map((item) => [basename(item.name), item.command ?? item.kept])),
		).toMatchObject({ gone: held })
	})
})

describe('worktree help: what an unread read keeps', () => {
	it('the prune note -> a failed or damaged git read keeps the item, routed', () => {
		const note = WORKTREE_DEFINITION.entry.notes?.find((one) => one.startsWith('prune - merged'))

		expect(note).toContain(
			'or the git read it rests on fails or reads damaged data (named, with its route)',
		)
	})
})
