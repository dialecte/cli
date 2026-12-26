/** The throwaway proof and the gone-branch read answer their keep with its kind. */
import { basename } from 'node:path'

import { createThrowawayWorkspace } from '../../../test/lot-prune-workspace.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { goneBranchKeepOf, proveThrowaway } from './throwaway-proof.ts'

import { describe, expect, it } from 'vitest'

import type { ThrowawayWorkspace } from '../../../test/lot-prune-workspace.types.ts'

const COMMITTED = {
	'.gitignore': 'node_modules\ncoverage/\n',
	'src/index.ts': 'export {}\n',
}

const CHANGED = { 'src/index.ts': 'export const round = 1\n' }

function throwawayWorkspace(): ThrowawayWorkspace {
	return createThrowawayWorkspace({ committed: COMMITTED, changed: CHANGED })
}

function proofOf(workspace: ThrowawayWorkspace) {
	return proveThrowaway({
		main: workspace.repository,
		throwaway: workspace.throwaway,
		branch: workspace.branch,
		lotFolder: workspace.lotFolder,
		round: workspace.round,
		holders: [`refs/heads/${workspace.lotBranch}`, 'refs/heads/main'],
		landedTips: [],
		by: 'lot-prune',
	})
}

describe('the throwaway proof names its kind', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('goneBranchKeepOf, a HEAD naming a missing branch -> branch', () => {
		const workspace = throwawayWorkspace()
		const { throwaway, branch } = workspace
		git({ root: workspace.repository, args: ['update-ref', '-d', `refs/heads/${branch}`] })

		expect(goneBranchKeepOf({ worktree: throwaway, recordedTipOf: () => undefined })).toEqual({
			kept: `branch ${branch} is gone from ${throwaway}: restore it (git update-ref refs/heads/${branch} the last tip in .git/worktrees/${basename(throwaway)}/logs/HEAD "", create-only) or remove the worktree by hand; the cli keeps it`,
			keepKind: 'branch',
		})
	})

	it('headMoved, a throwaway off its branch -> branch', () => {
		const workspace = throwawayWorkspace()
		git({ root: workspace.throwaway, args: ['checkout', '-q', '-b', 'other'] })

		expect(proofOf(workspace)).toEqual({
			goes: false,
			kept: 'HEAD is not on feat/fix-round-1: other',
			keepKind: 'branch',
		})
	})

	it('hiddenFromStatus, a gitlink -> files', () => {
		const workspace = throwawayWorkspace()
		const head = git({ root: workspace.throwaway, args: ['rev-parse', 'HEAD'] }).trim()
		git({
			root: workspace.throwaway,
			args: ['update-index', '--add', '--cacheinfo', `160000,${head},vendor/sub`],
		})

		expect(proofOf(workspace)).toEqual({
			goes: false,
			kept: 'a submodule entry git status does not compare: vendor/sub',
			keepKind: 'files',
		})
	})

	it('changedNotKept, a path its round snapshot lacks -> files', () => {
		const workspace = throwawayWorkspace()
		writeFiles({ root: workspace.throwaway, files: { 'notes.txt': 'a reviewer note\n' } })

		expect(proofOf(workspace)).toEqual({
			goes: false,
			kept: 'round-1 differs: 1 path(s), first: notes.txt',
			keepKind: 'files',
		})
	})

	it('ignoredKept, an ignored file nothing rebuilds -> files', () => {
		const workspace = throwawayWorkspace()
		writeFiles({ root: workspace.throwaway, files: { 'coverage/index.html': '<p>run</p>\n' } })

		expect(proofOf(workspace)).toEqual({
			goes: false,
			kept: 'ignored files git worktree remove would delete: coverage/index.html',
			keepKind: 'files',
		})
	})

	it('lostCommits, a commit only its HEAD holds -> lostWork', () => {
		const workspace = throwawayWorkspace()
		const root = workspace.throwaway
		git({ root, args: ['checkout', '-q', '--detach'] })
		writeFiles({ root, files: { 'detached.txt': 'only a HEAD reflog holds this\n' } })
		git({ root, args: ['add', 'detached.txt'] })
		git({ root, args: ['commit', '-q', '-m', 'review: on a detached HEAD'] })
		const detached = git({ root, args: ['rev-parse', '--short=12', 'HEAD'] }).trim()
		git({ root, args: ['checkout', '-q', workspace.branch] })

		expect(proofOf(workspace)).toEqual({
			goes: false,
			kept: `1 commit(s) its removal would lose: ${detached}`,
			keepKind: 'lostWork',
		})
	})
})
