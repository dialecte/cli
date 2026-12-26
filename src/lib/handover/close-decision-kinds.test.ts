/** A close decision and a lot prune worktree fact answer their keep with its kind. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeStoreLot } from '../../../test/brief-workspace.ts'
import { LANDING_NOW } from '../../../test/landing-lot.constants.ts'
import {
	cancelLot,
	commitAfterLanding,
	landingLotOf,
	writeLandedFact,
} from '../../../test/landing-lot.ts'
import { landingHostOf, mergeOnOrigin } from '../../../test/landing-repository.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readLotPruneFacts } from '../cleanup/lot-prune-facts.ts'
import { listWorktrees } from '../worktree/add-worktree.ts'
import { decideCloseTargets } from './close-handovers.ts'
import { closeTargetsOf, settleCloseTargets } from './close-targets.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A store lot landed by a fast-forward on origin, its landed fact written, its worktree clean. */
function landedLot(): LandingLot {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: lot.tip })
	return lot
}

/** What `lot close` decides for one argument, nothing moved. */
function decisionsOf(params: { lot: LandingLot; name: string }) {
	const main = params.lot.repository.root
	const settled = settleCloseTargets({
		main,
		targets: closeTargetsOf({ main, names: [params.name], worktrees: listWorktrees(main) }),
		host: landingHostOf({}).host,
		now: LANDING_NOW,
	})
	return decideCloseTargets({
		cwd: main,
		runFrom: main,
		settled,
		listProcesses: () => [],
		scratchRoots: [],
		by: 'lot-close',
	})
}

describe('a close decision names its kind', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('whyKeep, a dirty worktree nothing else keeps -> ownFiles', () => {
		const lot = landedLot()
		writeFileSync(join(lot.worktree, 'src/x.ts'), 'export const x = 2\n')

		expect(decisionsOf({ lot, name: lot.name })).toEqual([
			{ kept: `dirty: 1 path(s) git status lists in ${lot.worktree}`, keepKind: 'ownFiles' },
		])
	})

	it('whyKeepContents, a commit since the landing -> unlanded', () => {
		const lot = landedLot()
		const after = commitAfterLanding({ lot, file: 'src/after.ts' })

		expect(decisionsOf({ lot, name: lot.name })).toEqual([
			{
				kept: `1 commit(s) made since its landing: ${after.slice(0, 12)} (look: git -C ${lot.worktree} reflog HEAD)`,
				keepKind: 'unlanded',
			},
		])
	})

	it('decideTarget, a lot naming no worktree -> notTarget', () => {
		const lot = landingLotOf()
		const name = '0002-repo-none'
		writeStoreLot({
			workspace: lot.workspace,
			name,
			scope: ['src/none.ts'],
			simulated: true,
			repository: lot.repository.root,
			base: { ref: 'main', commit: lot.workspace.commit },
		})
		cancelLot({ ...lot, name })

		expect(decisionsOf({ lot, name })).toEqual([
			{
				kept: `the lot ${name} names no worktree on disk: nothing to close`,
				keepKind: 'notTarget',
			},
		])
	})

	it('closeDecisionsOf, an argument naming no lot nor hand-over -> notTarget', () => {
		const lot = landingLotOf()

		expect(decisionsOf({ lot, name: 'no-such-name' })).toEqual([
			{
				kept: 'no hand-over nor lot named or indexed no-such-name: nothing closed for it',
				keepKind: 'notTarget',
			},
		])
	})

	it('whyKeep, a worktree holding a path hidden from git status -> files', () => {
		const lot = landedLot()
		git({ root: lot.worktree, args: ['update-index', '--skip-worktree', 'src/x.ts'] })
		writeFiles({ root: lot.worktree, files: { 'src/x.ts': 'hidden edit\n' } })

		expect(decisionsOf({ lot, name: lot.name })).toEqual([
			{ kept: '1 path(s) hidden from git status, first: src/x.ts', keepKind: 'files' },
		])
	})

	it('decideWorktrees, a lot whose landing is still open -> unlanded', () => {
		const lot = landingLotOf()

		const facts = readLotPruneFacts({
			lotFolders: [lot.lotFolder],
			host: undefined,
			now: LANDING_NOW,
			runFrom: lot.repository.root,
			by: 'lot-prune',
			listProcesses: () => [],
			scratchRoots: [],
		})

		expect(
			facts.repositories.flatMap((repository) =>
				'lots' in repository
					? repository.lots.map((one) => ('worktree' in one ? one.worktree : one))
					: [],
			),
		).toEqual([
			{ path: lot.worktree, kept: 'not landed: its work is not in main', keepKind: 'unlanded' },
		])
	})
})
