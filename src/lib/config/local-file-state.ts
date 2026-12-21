import { spawnSync } from 'node:child_process'
import { basename, dirname } from 'node:path'

import { GIT_READ_ENVIRONMENT } from '../git.constants.ts'
import {
	CASE_INSENSITIVE_PATHSPEC,
	CHECK_IGNORE_EXIT,
	GIT_MESSAGE_ENVIRONMENT,
	PATHSPEC_SWITCHES_OFF,
} from './config.constants.ts'

import type { LocalFileState } from './config.types.ts'

/**
 * What git says of the local settings file `localFile`, asked at its folder (the main checkout's top): tracked when
 * the index holds it (under any case), else ignored or exposed by `check-ignore`'s exit status; unreadable, with one
 * line of why, when git cannot answer. Only statuses are read, never git's text beyond that line; nothing throws.
 *
 * @intent tell whether personal settings in this file could be committed
 * @internal
 */
export function localFileStateOf(params: { localFile: string }): LocalFileState {
	const root = dirname(params.localFile)
	const name = basename(params.localFile)
	const listed = runGit({
		root,
		args: ['ls-files', '-z', '--', `${CASE_INSENSITIVE_PATHSPEC}${name}`],
	})
	if ('failure' in listed) return { state: 'unreadable', reason: listed.failure }
	if (listed.stdout !== '') return { state: 'tracked' }
	const checked = runGit({
		root,
		args: ['check-ignore', '-q', '--', name],
		accepts: Object.values(CHECK_IGNORE_EXIT),
	})
	if ('failure' in checked) return { state: 'unreadable', reason: checked.failure }
	return { state: checked.status === CHECK_IGNORE_EXIT.ignored ? 'ignored' : 'exposed' }
}

/** One git call: its status and output, or the one line of why it failed (a status outside `accepts`, default 0). */
function runGit(params: {
	root: string
	args: string[]
	accepts?: readonly number[]
}): { status: number; stdout: string } | { failure: string } {
	const result = spawnSync('git', params.args, {
		cwd: params.root,
		encoding: 'utf8',
		env: {
			...process.env,
			...GIT_READ_ENVIRONMENT,
			...GIT_MESSAGE_ENVIRONMENT,
			...PATHSPEC_SWITCHES_OFF,
		},
	})
	if (result.error !== undefined) return { failure: result.error.message }
	if (result.status !== null && (params.accepts ?? [0]).includes(result.status))
		return { status: result.status, stdout: result.stdout }
	const line = result.stderr.trim().split('\n')[0]
	if (line !== '') return { failure: line }
	return { failure: `git ${params.args.join(' ')} exited ${result.status ?? result.signal}` }
}
