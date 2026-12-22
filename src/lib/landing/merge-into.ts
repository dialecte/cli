import { spawnSync } from 'node:child_process'

import { firstLineOf } from '../coordination/bounded-git.ts'
import { firstLineOf as errorFirstLineOf } from '../error-reason.ts'
import { readGit, tryReadGit } from '../git.ts'
import { MERGE_HEAD_LEFT, MERGE_HEAD_REF, MERGE_MESSAGE } from './merge-into.constants.ts'

import type { MergeIntoAnswer, MergeIntoParams } from './merge-into.types.ts'

/**
 * Merges `tip` into the lot checked out in `worktree` with a merge commit (never a fast-forward) whose message is
 * `MERGE_MESSAGE` naming `role`. A merge that stops is always undone (`git merge --abort` while `MERGE_HEAD` exists),
 * and the outcome is read from `MERGE_HEAD` and the unmerged files, never from git's text: `conflict` with the files,
 * `notUndone` when the abort fails or `MERGE_HEAD` stays, `failed` otherwise (a hook refused, a read failed). Never
 * throws for a git failure.
 */
export function mergeInto(params: MergeIntoParams): MergeIntoAnswer {
	const { worktree } = params
	const message = MERGE_MESSAGE.replace('{role}', params.role)
	const merge = spawnSync(
		'git',
		['merge', '--quiet', '--no-ff', '--no-log', '--no-edit', '-m', message, params.tip],
		{ cwd: worktree, encoding: 'utf8' },
	)
	if (merge.status === 0)
		return { kind: 'done', head: readGit({ root: worktree, args: ['rev-parse', 'HEAD'] }).trim() }
	const unmerged = unmergedFilesOf({ worktree })
	const abort = hasMergeHead({ worktree })
		? spawnSync('git', ['merge', '--abort'], { cwd: worktree, encoding: 'utf8' })
		: undefined
	const files = 'files' in unmerged ? unmerged.files : []
	if (abort !== undefined && abort.status !== 0)
		return { kind: 'notUndone', files, reason: firstLineOf({ ...abort, timedOut: false }) }
	if (hasMergeHead({ worktree }))
		return {
			kind: 'notUndone',
			files,
			reason: MERGE_HEAD_LEFT,
		}
	if ('reason' in unmerged) return { kind: 'failed', reason: unmerged.reason }
	if (files.length > 0) return { kind: 'conflict', files }
	return { kind: 'failed', reason: firstLineOf({ ...merge, timedOut: false }) }
}

/** The worktree's unmerged files, or why they cannot be read. */
function unmergedFilesOf(params: { worktree: string }): { files: string[] } | { reason: string } {
	try {
		const listed = readGit({
			root: params.worktree,
			args: ['diff', '--name-only', '--diff-filter=U'],
		})
		return { files: listed.split('\n').filter(Boolean) }
	} catch (error) {
		return { reason: errorFirstLineOf(error) }
	}
}

/** Whether the worktree is mid-merge: `MERGE_HEAD` resolves. */
function hasMergeHead(params: { worktree: string }): boolean {
	return (
		tryReadGit({ root: params.worktree, args: ['rev-parse', '-q', '--verify', MERGE_HEAD_REF] }) !==
		undefined
	)
}
