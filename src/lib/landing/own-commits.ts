/** A lot's record of its own commits (`own-commits.log`), read from files only: no git. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { OWN_COMMIT_LINE_PATTERN, OWN_COMMITS_FILE } from './own-commits.constants.ts'

/**
 * The commits the lot's record holds; undefined when the lot has no record (a legacy lot). Unreadable lines are skipped.
 *
 * @intent read which commits a lot made itself
 * @internal
 */
export function readOwnCommits(params: { lotFolder: string }): ReadonlySet<string> | undefined {
	const path = join(params.lotFolder, OWN_COMMITS_FILE)
	if (!existsSync(path)) return undefined
	return new Set(
		readFileSync(path, 'utf8')
			.split('\n')
			.flatMap(function commitOfLine(line) {
				const commit = OWN_COMMIT_LINE_PATTERN.exec(line.trim())?.[1]
				return commit === undefined ? [] : [commit]
			}),
	)
}
