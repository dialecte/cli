/**
 * The facts of a cli's sources, read by its build (`tsup.config.ts`, which stamps them into it) and by a run from
 * the sources.
 */
import { REPOSITORY_ENVIRONMENT_VARIABLES } from '../git-environment.constants.ts'
import { readGit } from '../git.ts'
import { BUILD_SOURCES } from './judge.constants.ts'

import type { SourceFacts } from './judge.types.ts'

/**
 * HEAD of the checkout at `root`, and whether anything in the build sources is not committed, untracked files
 * included; no commit and dirty when git cannot answer.
 *
 * @intent name the sources a cli is made from
 * @internal
 */
export function sourceFactsOf(params: { root: string }): SourceFacts {
	const { root } = params
	// a build runs in tsup, started by a git hook or not: the variables naming another repository are dropped
	const environment = Object.fromEntries(
		REPOSITORY_ENVIRONMENT_VARIABLES.map((name) => [name, undefined]),
	)
	try {
		const commit = readGit({ root, args: ['rev-parse', 'HEAD'], environment }).trim()
		const changed = readGit({
			root,
			args: ['status', '--porcelain', '--untracked-files=normal', '--', ...BUILD_SOURCES],
			environment,
		})
		return { commit, dirty: changed !== '' }
	} catch {
		return { commit: null, dirty: true }
	}
}
