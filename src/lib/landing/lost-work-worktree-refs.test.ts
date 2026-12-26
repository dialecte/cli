/**
 * `lostWork` and a worktree's own refs (L0b2 carry-over): a commit only a per-worktree ref holds (`refs/worktree/*`,
 * `refs/bisect/*`, written from inside that worktree) is among the removed worktree's records, so its removal names it.
 */
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { commitDetached, headOf, strayCommitOf } from '../../../test/landing-repository.ts'
import { git, initializeRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readLostWork } from './lost-work.ts'

import { describe, expect, it } from 'vitest'

/** A repository on main and a worktree `side` on its own branch at main, both real paths. */
function repositoryWithWorktree(): { root: string; worktree: string } {
	const top = realpathSync(temporaryFolder('dialecte-worktree-refs-'))
	const root = initializeRepository({ root: join(top, 'repository') })
	const path = join(top, 'side')
	git({ root, args: ['worktree', 'add', '-q', '-b', 'side', path, 'main'] })
	return { root, worktree: realpathSync(path) }
}

const OWN_REFS: { title: string; ref: string }[] = [
	{ title: 'refs/worktree/keep', ref: 'refs/worktree/keep' },
	{ title: 'refs/bisect/bad', ref: 'refs/bisect/bad' },
]

describe('lostWork: a worktree’s own refs', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of OWN_REFS)
		it(`a commit only ${row.title} of the removed worktree holds → its removal would lose it`, () => {
			const { root, worktree } = repositoryWithWorktree()
			const held = strayCommitOf({ root: worktree, parent: headOf(worktree) })
			git({ root: worktree, args: ['update-ref', row.ref, held] })

			expect(
				readLostWork({ root, removes: { worktrees: [worktree], branches: [] }, landedTips: [] }),
			).toEqual({ lost: [expect.objectContaining({ commit: held })] })
		})
})

describe(
	'readLostWork: a worktree git cannot read from its folder',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a relative gitdir, its folder gone -> the detached commit of its HEAD reflog lost', () => {
			const { root, worktree } = repositoryWithWorktree()
			// git 2.48 writes these itself (worktree.useRelativePaths); written here for any git
			const admin = join(root, '.git', 'worktrees', 'side')
			const files = { 'stray.txt': 'stray\n' }
			const stray = commitDetached({ worktree, files, reattach: true })
			writeFileSync(join(admin, 'gitdir'), `${relative(admin, join(worktree, '.git'))}\n`)
			rmSync(worktree, { recursive: true })

			expect(
				readLostWork({ root, removes: { worktrees: [worktree], branches: [] }, landedTips: [] }),
			).toEqual({ lost: [expect.objectContaining({ commit: stray })] })
		})

		it('an empty .git folder in place of the .git file -> unread, never read from an outer repository', () => {
			const { root, worktree } = repositoryWithWorktree()
			const gitFile = join(worktree, '.git')
			rmSync(gitFile)
			mkdirSync(gitFile)

			expect(
				readLostWork({ root, removes: { worktrees: [worktree], branches: [] }, landedTips: [] }),
			).toEqual({
				unread: {
					why: `could not read the HEAD of ${worktree}: ${gitFile} is not a file`,
					kind: 'named',
				},
			})
		})

		it('a folder missing only its .git file -> unread, never nothing lost', () => {
			const { root, worktree } = repositoryWithWorktree()
			rmSync(join(worktree, '.git'))

			expect(
				readLostWork({ root, removes: { worktrees: [worktree], branches: [] }, landedTips: [] }),
			).toEqual({
				unread: {
					why: `could not read the HEAD of ${worktree}: ${join(worktree, '.git')} is missing`,
					kind: 'named',
				},
			})
		})
	},
)
