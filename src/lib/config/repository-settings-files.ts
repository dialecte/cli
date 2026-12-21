import { basename, dirname, join, resolve } from 'node:path'

import { firstLineOf } from '../error-reason.ts'
import { readGit } from '../git.ts'
import {
	GIT_FOLDER_NAME,
	GIT_MESSAGE_ENVIRONMENT,
	LOCAL_CONFIG_FILE_NAME,
	NO_REPOSITORY_PATTERN,
	POLICY_FILE_NAME,
} from './config.constants.ts'

import type { RepositorySettingsFiles } from './config.types.ts'

/**
 * Where the policy file and `.dialecterc.local` of the repository holding `root` are, found through the git common
 * dir so every linked worktree sees the same two files; none outside a repository, and no local file when the
 * common dir is no `.git` folder (a bare repository, a separate git dir, a submodule).
 */
export function repositorySettingsFilesOf(params: { root: string }): RepositorySettingsFiles {
	let common: string
	try {
		const printed = readGit({
			root: params.root,
			args: ['rev-parse', '--path-format=absolute', '--git-common-dir'],
			environment: GIT_MESSAGE_ENVIRONMENT,
		}).trim()
		common = resolve(params.root, printed)
	} catch (error) {
		const reason = gitFailureOf(error)
		return reason === undefined ? { outcome: 'none' } : { outcome: 'unreadable', reason }
	}
	return {
		outcome: 'found',
		policyFile: join(common, POLICY_FILE_NAME),
		localFile:
			basename(common) === GIT_FOLDER_NAME
				? join(dirname(common), LOCAL_CONFIG_FILE_NAME)
				: undefined,
	}
}

/** The reason git could not locate the repository, or undefined when git found none. */
export function gitFailureOf(error: unknown): string | undefined {
	const message = error instanceof Error ? error.message : String(error)
	return NO_REPOSITORY_PATTERN.test(message) ? undefined : firstLineOf(error)
}
