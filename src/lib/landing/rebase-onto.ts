import { spawnSync } from 'node:child_process'

import { firstLineOf } from '../coordination/bounded-git.ts'
import { readGit } from '../git.ts'

import type { RebaseOntoAnswer, RebaseOntoParams } from './rebase-onto.types.ts'

/**
 * `git rebase --onto <onto> <upstream>` of the lot checked out in `worktree`, the one rebase every land move makes
 * (onto origin's base, the parent's tip, off a merged parent, onto the host's rewrite): `done` with the replayed
 * commits' range (`<onto>..HEAD`); a rebase that stops is aborted, `conflict` naming the unmerged files, or
 * `notUndone` with the abort's reason when the abort fails. Each caller words the answer in its own lines.
 */
export function rebaseOnto(params: RebaseOntoParams): RebaseOntoAnswer {
	const { worktree, onto } = params
	const rebase = spawnSync('git', ['rebase', '--quiet', '--onto', onto, params.upstream], {
		cwd: worktree,
		encoding: 'utf8',
	})
	if (rebase.status === 0) return { kind: 'done', wrote: `${onto}..HEAD` }
	const files = readGit({ root: worktree, args: ['diff', '--name-only', '--diff-filter=U'] })
		.split('\n')
		.filter(Boolean)
	const abort = spawnSync('git', ['rebase', '--abort'], { cwd: worktree, encoding: 'utf8' })
	if (abort.status !== 0)
		return { kind: 'notUndone', files, reason: firstLineOf({ ...abort, timedOut: false }) }
	return { kind: 'conflict', files }
}
