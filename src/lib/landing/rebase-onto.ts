import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

import { firstLineOf } from '../coordination/bounded-git.ts'
import { readGit } from '../git.ts'
import { REBASE_STATE_LEFT, REBASE_STATE_PATHS } from './rebase-onto.constants.ts'

import type { RebaseOntoAnswer, RebaseOntoParams } from './rebase-onto.types.ts'

/**
 * `git rebase --onto <onto> <upstream>` of the lot checked out in `worktree`, the one rebase every land move makes
 * (onto origin's base, the parent's tip, off a merged parent, onto the host's rewrite): `done` with the replayed
 * commits' range (`<onto>..HEAD`). A rebase that stops is undone only while one is in progress, the outcome read from
 * git's rebase state, never from its text: `conflict` naming the unmerged files, `notUndone` when the abort fails or
 * the rebase stays, `failed` with git's first line when no rebase started (a hook refused it). Each caller words the
 * answer in its own lines.
 */
export function rebaseOnto(params: RebaseOntoParams): RebaseOntoAnswer {
	const { worktree, onto } = params
	const rebase = spawnSync('git', ['rebase', '--quiet', '--onto', onto, params.upstream], {
		cwd: worktree,
		encoding: 'utf8',
	})
	if (rebase.status === 0) return { kind: 'done', wrote: `${onto}..HEAD` }
	if (!isRebasing({ worktree }))
		return { kind: 'failed', reason: firstLineOf({ ...rebase, timedOut: false }) }
	const files = readGit({ root: worktree, args: ['diff', '--name-only', '--diff-filter=U'] })
		.split('\n')
		.filter(Boolean)
	const abort = spawnSync('git', ['rebase', '--abort'], { cwd: worktree, encoding: 'utf8' })
	if (abort.status !== 0)
		return { kind: 'notUndone', files, reason: firstLineOf({ ...abort, timedOut: false }) }
	if (isRebasing({ worktree })) return { kind: 'notUndone', files, reason: REBASE_STATE_LEFT }
	return { kind: 'conflict', files }
}

/**
 * Whether git holds a rebase in progress in `worktree`: one of its rebase state folders exists.
 *
 * @intent tell whether a worktree is stopped in a rebase
 * @internal
 */
export function isRebasing(params: { worktree: string }): boolean {
	return REBASE_STATE_PATHS.some((state) => {
		const path = readGit({ root: params.worktree, args: ['rev-parse', '--git-path', state] }).trim()
		return existsSync(isAbsolute(path) ? path : join(params.worktree, path))
	})
}
