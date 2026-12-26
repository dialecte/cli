/**
 * `worktree prune --json`: a worktree kept for its work, or for a path git status hides, names the kind of its keep
 * beside its line. Each case leaves one reason to keep the worktree.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { REFUSED_READ } from '../../test/failing-git.constants.ts'
import { failGitReadsOf } from '../../test/failing-git.ts'
import { LOT_FILE } from '../../test/landing-repository.constants.ts'
import {
	commitDetached,
	commitThenReset,
	landingRepositoryOf,
	mergeOnOrigin,
} from '../../test/landing-repository.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { worktreePruneJsonItemsOf } from '../../test/worktree-prune-items.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingRepository } from '../../test/landing-repository.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** No process anywhere. */
function noProcess(): [] {
	return []
}

/** The lot's worktree holds one commit its base does not. */
function workNotInTheBase(): { repository: LandingRepository; kept: string } {
	const repository = landingRepositoryOf()
	const kept = `${repository.branch}: not landed: its work is not in main`
	return { repository, kept }
}

/** Merged, a commit made on a detached HEAD, the branch checked out again, then the folder deleted. */
function goneWithDetachedCommit(): { repository: LandingRepository; kept: string } {
	const repository = landingRepositoryOf()
	mergeOnOrigin({ repository, how: 'fast-forward' })
	const detached = commitDetached({
		worktree: repository.worktree,
		files: { 'src/detached.ts': 'export {}\n' },
		reattach: true,
	})
	rmSync(repository.worktree, { recursive: true })
	const kept = `${repository.branch}: 1 commit(s) its removal would lose: ${detached.slice(0, 12)}`
	return { repository, kept }
}

/** Merged, then the HEAD reflog line of a dropped commit cut: git reads the reflog, one entry unlisted. */
function damagedHeadReflog(): { repository: LandingRepository; kept: string } {
	const repository = landingRepositoryOf()
	const { root, worktree, branch } = repository
	mergeOnOrigin({ repository, how: 'fast-forward' })
	const dropped = commitThenReset({ worktree, files: { 'src/dropped.ts': 'export {}\n' } })
	const file = resolve(
		worktree,
		git({ root: worktree, args: ['rev-parse', '--git-path', 'logs/HEAD'] }).trim(),
	)
	const lines = readFileSync(file, 'utf8').split('\n')
	const cut = lines.map((line) => (line.slice(41, 81) === dropped ? line.slice(0, 50) : line))
	writeFileSync(file, cut.join('\n'))
	const kept = `${branch}: could not read the reflog of HEAD: 1 entr(ies) git did not list in ${file}; git reads it as valid, so a run again refuses again; to delete it anyway: cd ${root} && git worktree remove --force ${worktree}`
	return { repository, kept }
}

/** Merged, then a file flagged skip-worktree and edited: git status reads clean. */
function skipWorktreeEdit(): { repository: LandingRepository; kept: string } {
	const repository = landingRepositoryOf()
	const { worktree, branch } = repository
	mergeOnOrigin({ repository, how: 'fast-forward' })
	git({ root: worktree, args: ['update-index', '--skip-worktree', LOT_FILE] })
	writeFileSync(join(worktree, LOT_FILE), 'export const edited = 1\n')
	const kept = `${branch}: 1 path(s) hidden from git status, first: ${LOT_FILE}`
	return { repository, kept }
}

/** Merged and clean, the read of the flagged paths refused. */
function hiddenPathsNotRead(): { repository: LandingRepository; kept: string } {
	const repository = landingRepositoryOf()
	mergeOnOrigin({ repository, how: 'fast-forward' })
	failGitReadsOf({ pattern: 'ls-files -v -z' })
	const kept = `${repository.branch}: hidden paths not read: git ls-files -v -z: ${REFUSED_READ}`
	return { repository, kept }
}

describe(
	'worktree prune --json: the kind of a keep for work and hidden paths',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'work not in the base -> unlanded',
				arrange: workNotInTheBase,
				keepKind: 'unlanded',
			},
			{
				name: 'a gone folder, its HEAD reflog alone holding a commit -> lostWork',
				arrange: goneWithDetachedCommit,
				keepKind: 'lostWork',
			},
			{ name: 'a damaged HEAD reflog -> unread', arrange: damagedHeadReflog, keepKind: 'unread' },
			{
				name: 'a skip-worktree file edited -> files',
				arrange: skipWorktreeEdit,
				keepKind: 'files',
			},
			{
				name: 'git ls-files -v failing -> unread',
				arrange: hiddenPathsNotRead,
				keepKind: 'unread',
			},
		])('$name', async ({ arrange, keepKind }) => {
			const { repository, kept } = arrange()
			const { root, worktree, branch } = repository

			const items = await worktreePruneJsonItemsOf({
				workspace: dirname(root),
				scratchRoot: temporaryFolder('dialecte-scratch-root-'),
				listProcesses: noProcess,
			})

			expect(items).toEqual([{ kind: 'worktree', name: worktree, branch, kept, keepKind }])
		})
	},
)
