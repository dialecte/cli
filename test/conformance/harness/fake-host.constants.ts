import { join } from 'node:path'

import { REQUIRED_CHECK_JOB } from '../../../src/lib/landing/flow.constants.ts'

import type { GithubFlag } from './fake-host.types.ts'

/** The folder of the fake `gh` and its state file, below the host's folder. */
export const HOST_BIN_FOLDER = 'bin'
export const HOST_STATE_FILE = 'host-state.json'

/** The process the fake `gh` runs. */
export const HOST_MAIN_FILE = join(import.meta.dirname, 'fake-host-main.ts')

/** The repository the fake host says it is. */
export const HOST_REPOSITORY_URL = 'https://github.com/scratch/greeting'

/** The flags of the call table that take no value. */
export const SWITCH_FLAGS: readonly string[] = [
	'--auto',
	'--disable-auto',
	'--draft',
	'--help',
	'--paginate',
	'--squash',
	'--undo',
	'--yes',
] satisfies readonly GithubFlag[]

/** Who writes the host's squash commits: a bare repository has no identity of its own. */
export const HOST_COMMIT_IDENTITY = {
	GIT_AUTHOR_NAME: 'Host',
	GIT_AUTHOR_EMAIL: 'host@example.com',
	GIT_COMMITTER_NAME: 'Host',
	GIT_COMMITTER_EMAIL: 'host@example.com',
} as const

/** The one check every change request has. */
export const HOST_CHECK = {
	__typename: 'CheckRun',
	workflowName: 'CI',
	name: REQUIRED_CHECK_JOB,
} as const

/** The first words of what the host says of a call it does not know. */
export const UNKNOWN_CALL_TEXT = 'unknown call:'

/** What `gh` says of `gh stack` when the extension is not installed. */
export const NO_STACK_TEXT = 'unknown command "stack" for "gh"'

/**
 * What the queue settings read answers, as `gh` writes it: the base of every change request has a merge queue. Kept as
 * text: its field names are the vendor's own.
 */
export const QUEUE_SETTINGS_TEXT =
	'{"autoMergeAllowed":true,"pullRequest":{"isMergeQueueEnabled":true}}'
