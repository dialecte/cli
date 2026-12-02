/**
 * A lot's own commits as git reaches them (LA design, section 3.3): the recorded ones its tip reaches beyond its cut,
 * and whether they hold work, the clean merges (a merge commit whose tree is the clean merge of its parents) left out.
 */
import { spawnSync } from 'node:child_process'

import { GIT_READ_ENVIRONMENT } from '../git.constants.ts'
import { readGit } from '../git.ts'
import { LOT_COMMIT_FORMAT, TREE_ID_PATTERN } from './own-commits.constants.ts'

import type { LotCommit } from './lot-commits.types.ts'

/**
 * The recorded own commits `tip` reaches beyond `cut`, newest first, with their trees and parents: one `rev-list`, no
 * merge computed (`holdsLotWork` decides the work, only when a reader needs it).
 *
 * @intent read a recorded lot's own commits without judging its merges
 * @internal
 */
export function readOwnReached(params: {
	root: string
	cut: string
	tip: string
	ownCommits: ReadonlySet<string>
}): LotCommit[] {
	return reachedOf(params).filter((commit) => params.ownCommits.has(commit.id))
}

/**
 * Whether any of `commits` is work of the lot (not a clean merge); it stops at the first one, so a lot whose newest
 * own commit is a plain commit computes no merge.
 *
 * @intent tell whether a lot's own commits hold work, at the least cost
 * @internal
 */
export function holdsLotWork(params: { root: string; commits: readonly LotCommit[] }): boolean {
	return params.commits.some((commit) => !isCleanMerge({ root: params.root, commit }))
}

/** The commits `tip` reaches beyond `cut`, newest first (`rev-list --topo-order`), with their trees and parents. */
function reachedOf(params: { root: string; cut: string; tip: string }): LotCommit[] {
	return readGit({
		root: params.root,
		args: [
			'rev-list',
			'--topo-order',
			'--no-commit-header',
			LOT_COMMIT_FORMAT,
			params.tip,
			'--not',
			params.cut,
		],
	})
		.split('\n')
		.filter(Boolean)
		.map(commitOfLine)
}

/** A `%H %T %P` line: the commit, its tree, its parents. */
function commitOfLine(line: string): LotCommit {
	const [id = '', tree = '', ...parents] = line.split(' ')
	return { id, tree, parents }
}

/**
 * The commit merges two parents and its tree is their clean merge: it holds no resolution of the lot's. A conflict
 * (merge-tree exits 1 and still prints a tree) is a resolution; a merge git cannot compute (a missing object, more than
 * two parents) counts as clean, the side that never makes a lot read merged.
 */
function isCleanMerge(params: { root: string; commit: LotCommit }): boolean {
	const { parents, tree } = params.commit
	if (parents.length < 2) return false
	if (parents.length > 2) return true
	const run = spawnSync('git', ['merge-tree', '--write-tree', parents[0] ?? '', parents[1] ?? ''], {
		cwd: params.root,
		encoding: 'utf8',
		env: { ...process.env, ...GIT_READ_ENVIRONMENT },
	})
	const merged = run.stdout?.split('\n')[0]?.trim() ?? ''
	if (run.error === undefined && run.status === 0) return merged === tree
	if (run.error === undefined && run.status === 1 && TREE_ID_PATTERN.test(merged)) return false
	return true
}
