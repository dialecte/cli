/**
 * The rebase helper every land move uses: a rebase that stops is undone only while one is in progress, so a rebase git
 * refuses before it starts (a hook) is a plain failure, never a worktree left mid-rebase. Real git in a scratch
 * repository.
 */
import { chmodSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { rebaseOnto } from './rebase-onto.ts'

import { describe, expect, it } from 'vitest'

const HOOK_ERROR = 'rebase refused by the hook'

/**
 * A repository whose `lot` branch, checked out, holds one commit of its own on the base commit, and whose `tip` branch
 * holds one commit of its own file on the same base: a clean rebase of the lot onto the tip.
 */
function lotBehindTip(): { worktree: string; before: string } {
	const worktree = initializeRepository({
		root: temporaryFolder('dialecte-rebase-onto-'),
		files: { 'x.txt': 'base\n' },
	})
	git({ root: worktree, args: ['switch', '-q', '-c', 'tip'] })
	writeFiles({ root: worktree, files: { 'tip.txt': 'tip\n' } })
	git({ root: worktree, args: ['add', '-A'] })
	git({ root: worktree, args: ['commit', '-q', '-m', 'feat(x): the tip'] })
	git({ root: worktree, args: ['switch', '-q', '-c', 'lot', 'main'] })
	writeFiles({ root: worktree, files: { 'x.txt': 'lot\n' } })
	git({ root: worktree, args: ['commit', '-qam', 'feat(x): the lot'] })
	return { worktree, before: git({ root: worktree, args: ['rev-parse', 'HEAD'] }).trim() }
}

/** A `pre-rebase` hook in the repository that refuses every rebase before it starts. */
function refuseRebases(params: { worktree: string }): void {
	const hook = join(params.worktree, '.git', 'hooks', 'pre-rebase')
	writeFileSync(hook, `#!/bin/sh\necho "${HOOK_ERROR}" >&2\nexit 1\n`)
	chmodSync(hook, 0o755)
}

/** Whether the worktree is mid-rebase: git's rebase state folder exists. */
function midRebase(params: { worktree: string }): boolean {
	return ['rebase-merge', 'rebase-apply'].some((state) =>
		existsSync(join(params.worktree, '.git', state)),
	)
}

describe('rebaseOnto', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it("a pre-rebase hook that exits 1 -> failed with the hook's line, not mid-rebase, HEAD as before", () => {
		const { worktree, before } = lotBehindTip()
		refuseRebases({ worktree })

		expect({
			answer: rebaseOnto({ worktree, onto: 'tip', upstream: 'tip' }),
			midRebase: midRebase({ worktree }),
			head: git({ root: worktree, args: ['rev-parse', 'HEAD'] }).trim(),
		}).toEqual({
			answer: { kind: 'failed', reason: expect.stringContaining(HOOK_ERROR) },
			midRebase: false,
			head: before,
		})
	})
})
