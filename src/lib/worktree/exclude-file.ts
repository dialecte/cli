/** The one writer of a repository's shared exclude file (`info/exclude`, read by every worktree). */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'

import { readGit } from '../git.ts'

/** Adds each of `lines` the exclude file does not hold yet. */
export function excludeLines(params: { worktree: string; lines: readonly string[] }): void {
	const exclude = readGit({
		root: params.worktree,
		args: ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude'],
	}).trim()
	const text = existsSync(exclude) ? readFileSync(exclude, 'utf8') : ''
	const held = text.split('\n')
	const added = params.lines.filter((line) => !held.includes(line))
	if (added.length === 0) return
	mkdirSync(dirname(exclude), { recursive: true })
	appendFileSync(exclude, `${text && !text.endsWith('\n') ? '\n' : ''}${added.join('\n')}\n`)
}
