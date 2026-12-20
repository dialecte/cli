import { basename, dirname, join } from 'node:path'

import { commonGitFolderOf } from '../git.ts'
import { LOCAL_CONFIG_FILE_NAME, POLICY_FILE_NAME, GIT_FOLDER_NAME } from './config.constants.ts'

import type { RepositorySettingsFiles } from './config.types.ts'

/**
 * Where the policy file and `.dialecterc.local` of the repository holding `root` are, found through the git common
 * dir so every linked worktree sees the same two files; none outside a repository, and no local file when the
 * common dir is no `.git` folder (a bare repository, a separate git dir, a submodule).
 */
export function repositorySettingsFilesOf(params: { root: string }): RepositorySettingsFiles {
	let common: string
	try {
		common = commonGitFolderOf(params.root)
	} catch {
		return {}
	}
	return {
		policyFile: join(common, POLICY_FILE_NAME),
		localFile:
			basename(common) === GIT_FOLDER_NAME
				? join(dirname(common), LOCAL_CONFIG_FILE_NAME)
				: undefined,
	}
}
