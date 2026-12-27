import { existsSync } from 'node:fs'

import { SQUASH_MESSAGE_FILE } from './git-operation.constants.ts'
import { tryReadGit } from './git.ts'
import { REBASE_STATE_PATHS } from './landing/rebase-onto.constants.ts'

import type { GitOperation } from './git-operation.types.ts'

/**
 * The git operation in progress in the worktree at `root`, looked for in this order: a merge (MERGE_HEAD resolves), a
 * rebase (its `rebase-merge` or `rebase-apply` folder exists) or a squash merge (its SQUASH_MSG exists); undefined when
 * none is, or git cannot be read.
 */
export function operationInProgressOf(params: { root: string }): GitOperation | undefined {
	const { root } = params
	if (tryReadGit({ root, args: ['rev-parse', '-q', '--verify', 'MERGE_HEAD'] }) !== undefined)
		return 'merge'
	if (REBASE_STATE_PATHS.some((name) => isInGitFolder({ root, name }))) return 'rebase'
	return isInGitFolder({ root, name: SQUASH_MESSAGE_FILE }) ? 'squash' : undefined
}

/** Whether `name` exists in the worktree's own git folder (a linked worktree's `.git` is a file). */
function isInGitFolder(params: { root: string; name: string }): boolean {
	const path = tryReadGit({
		root: params.root,
		args: ['rev-parse', '--path-format=absolute', '--git-path', params.name],
	})?.trim()
	return path !== undefined && existsSync(path)
}
