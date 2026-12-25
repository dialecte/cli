/**
 * The worktrees made outside the engine, told apart from every one the engine claims. Paths only: nothing is read.
 */
import { realpathSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { WORKTREES_FOLDER } from '../workspace.constants.ts'
import { POOL_FOLDER_PREFIX, TRASH_FOLDER } from '../worktree/worktree.constants.ts'
import { outsideWorktreesOf } from './outside-worktrees.ts'

import { describe, expect, it } from 'vitest'

describe('the worktrees made outside the engine', () => {
	it('`outsideWorktreesOf` → only worktrees no lot, entry, throwaway, pool, trash or scratch owns', () => {
		const workspace = realpathSync(temporaryFolder('dialecte-outside-'))
		const scratchRoot = realpathSync(temporaryFolder('dialecte-outside-scratch-'))
		const worktrees = join(workspace, WORKTREES_FOLDER)
		const main = join(workspace, 'repo')
		const lot = { path: join(worktrees, '0001-repo-x'), branch: 'feat/x' }
		const throwaway = { path: join(worktrees, '0001-repo-x-round-1'), branch: 'feat/x-round-1' }
		const entry = { path: join(worktrees, 'handed-over'), branch: 'fix/entry' }
		const pooled = { path: join(worktrees, `${POOL_FOLDER_PREFIX}repo-1`) }
		const trashed = { path: join(worktrees, TRASH_FOLDER, '0002-repo-y-time') }
		const rehearsed = { path: join(scratchRoot, 'rehearsal') }
		// beside the scratch root, its path starting with the root's: not under it
		const sibling = { path: join(`${scratchRoot}-2`, 'work') }
		const handMade = { path: join(worktrees, 'hand-made'), branch: 'hand/made' }
		const elsewhere = { path: join(workspace, 'elsewhere') }

		expect(
			outsideWorktreesOf({
				worktrees: [
					{ path: main, branch: 'main' },
					lot,
					throwaway,
					entry,
					pooled,
					trashed,
					rehearsed,
					sibling,
					handMade,
					elsewhere,
				],
				owned: {
					main,
					paths: [lot.path, throwaway.path, entry.path],
					scratchRoots: [scratchRoot],
				},
			}),
		).toEqual([sibling, handMade, elsewhere])
	})

	it('`outsideWorktreesOf`, a worktree gone from disk its lot names through a link → still claimed', () => {
		const workspace = realpathSync(temporaryFolder('dialecte-outside-'))
		const link = join(realpathSync(temporaryFolder('dialecte-outside-link-')), 'workspace')
		symlinkSync(workspace, link)
		const main = join(workspace, 'repo')
		const gone = { path: join(workspace, WORKTREES_FOLDER, '0001-repo-x'), branch: 'feat/x' }

		expect(
			outsideWorktreesOf({
				worktrees: [{ path: main, branch: 'main' }, gone],
				owned: { main, paths: [join(link, WORKTREES_FOLDER, '0001-repo-x')], scratchRoots: [] },
			}),
		).toEqual([])
	})
})
