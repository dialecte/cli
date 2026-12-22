/** A lot's shape, read from git: whether the commits a move would replay hold a merge commit. */
import { spawnSync } from 'node:child_process'

import { firstLineOf } from '../coordination/bounded-git.ts'

import type { LotShape } from './lot-shape.types.ts'

/**
 * The shape of the lot checked out in `worktree` against `upstream`, from one `git rev-list --merges --count
 * <upstream>..HEAD`: `merge` when a merge commit is among them, `linear` when none is, `{ reason }` (git's first
 * line) when git fails. Never throws for a git failure.
 */
export function lotShapeOf(params: { worktree: string; upstream: string }): LotShape {
	const listed = spawnSync('git', ['rev-list', '--merges', '--count', `${params.upstream}..HEAD`], {
		cwd: params.worktree,
		encoding: 'utf8',
	})
	if (listed.status !== 0) return { reason: firstLineOf({ ...listed, timedOut: false }) }
	return Number(listed.stdout.trim()) > 0 ? 'merge' : 'linear'
}
