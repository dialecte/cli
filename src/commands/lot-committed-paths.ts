/** The paths a started lot committed, read in its own worktree. */
import { existsSync } from 'node:fs'

import { errorTextOf } from '../lib/error-reason.ts'
import { listLotChangePaths } from '../lib/git.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { readIdentity } from '../lib/store/identity.ts'
import { resolveTddBase } from '../lib/tdd/tdd-base.ts'
import { LOT_BRIEF_LINES } from './lot-brief.constants.ts'

import type { CommittedRead } from './lot-brief-judge.types.ts'

/**
 * The paths the lot committed: its lot base against its branch HEAD, read in the lot's own worktree as land reads them
 * (both sides of a rename, deletions); the failure when the lot names no worktree, its worktree is missing (checked
 * before any git read there), its base does not read, or its base is head-kind (land refuses it too).
 *
 * @intent read what a lot committed before a move of its brief's paths is judged
 * @internal
 */
export function committedPathsOf(params: { lotFolder: string }): CommittedRead {
	const worktree = readIdentity(params)?.worktree
	if (typeof worktree !== 'string') return { failure: LOT_BRIEF_LINES.noWorktree }
	if (!existsSync(worktree))
		return { failure: LOT_BRIEF_LINES.missingWorktree.replace('{path}', () => worktree) }
	const base = resolveTddBase({ root: worktree, packageJson: readPackageJson(worktree) })
	if ('failure' in base) return base
	if (base.kind === 'head') return { failure: LOT_BRIEF_LINES.headBase }
	try {
		return { paths: listLotChangePaths({ root: worktree, from: base.commit, to: 'HEAD' }) }
	} catch (error) {
		return { failure: errorTextOf(error) }
	}
}
