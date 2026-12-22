/** A config workspace plus the repository's `.dialecterc.local` and policy file, and linked worktrees of it. */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createConfigWorkspace } from '../../../../test/config-workspace.ts'
import { git, temporaryFolder } from '../../../../test/scratch-repository.ts'
import { commonGitFolderOf } from '../../git.ts'

import type { SettingsWorkspace, SettingsWorkspaceParams } from './settings-workspace.types.ts'

/** A scratch repository with the files of `params` written where the reader looks for them. */
export function createSettingsWorkspace(params: SettingsWorkspaceParams = {}): SettingsWorkspace {
	const workspace = createConfigWorkspace(params)
	configureIgnoring({ root: workspace.root, ignored: params.ignored ?? true })
	const localFile = join(workspace.root, '.dialecterc.local')
	const policyFile = join(commonGitFolderOf(workspace.root), 'dialecte-policy.json')
	if (params.local !== undefined) writeFileSync(localFile, params.local)
	if (params.policy !== undefined) writeFileSync(policyFile, params.policy)
	return { ...workspace, localFile, policyFile }
}

/** `core.excludesFile` is an empty file; the local file's ignore rule goes in `.git/info/exclude` when `ignored`. */
function configureIgnoring(params: { root: string; ignored: boolean }): void {
	const { root } = params
	const excludesFile = join(temporaryFolder('dialecte-excludes-'), 'ignore')
	writeFileSync(excludesFile, '')
	git({ root, args: ['config', '--local', 'core.excludesFile', excludesFile] })
	if (!params.ignored) return
	const infoFolder = join(commonGitFolderOf(root), 'info')
	mkdirSync(infoFolder, { recursive: true })
	appendFileSync(join(infoFolder, 'exclude'), '/.dialecterc.local*\n')
}

/** A linked worktree of the workspace's repository, on a new branch, in its own temporary folder. */
export function addLinkedWorktree(workspace: SettingsWorkspace): string {
	const folder = join(temporaryFolder('dialecte-linked-'), 'linked')
	git({ root: workspace.root, args: ['worktree', 'add', '-q', '-b', 'linked-branch', folder] })
	return folder
}
