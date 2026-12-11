/**
 * The commit-first precondition: the reader of a worktree's uncommitted paths (git's own reading, a folder that is no
 * checkout unreadable) and the one line, or reason, each lot verb prints for it.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { tryReadGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { GIT_ENTRY } from '../store/store.constants.ts'
import {
	COMMIT_FIRST_LINES,
	COMMIT_FIRST_PRINT_SUFFIX,
	COMMIT_FIRST_VERBS,
	STATUS_ENTRY_PREFIX_LENGTH,
} from './uncommitted.constants.ts'

import type { CommitFirstVerb } from './uncommitted.types.ts'

/**
 * The sorted, de-duplicated paths git lists as changed in `worktree` (staged, unstaged, untracked each on its own, a
 * rename as its two paths; ignored never); undefined when git cannot read it, and for a folder with no `.git` entry
 * (no checkout: git would read the repository above it).
 */
export function uncommittedPathsOf(params: { worktree: string }): string[] | undefined {
	// a folder that is no checkout would read the status of a repository above it
	if (!existsSync(join(params.worktree, GIT_ENTRY))) return undefined
	const status = tryReadGit({
		root: params.worktree,
		args: ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'],
	})
	if (status === undefined) return undefined
	return [
		...new Set(
			status
				.split('\0')
				.filter(Boolean)
				.map((entry) => entry.slice(STATUS_ENTRY_PREFIX_LENGTH)),
		),
	].sort()
}

/** The one refusal line of `verb` for `lot`, or undefined when the worktree holds no uncommitted change. */
export function commitFirstRefusal(params: {
	verb: CommitFirstVerb
	lot: string
	worktree: string
	/** The invocation held `--print` (describe's re-run keeps it). */
	print?: boolean
}): string | undefined {
	const { verb, lot } = params
	const paths = uncommittedPathsOf({ worktree: params.worktree })
	if (paths?.length === 0) return undefined
	const { rerun, outcome } = COMMIT_FIRST_VERBS[verb]
	const filledRerun = `${fillMessage({ template: rerun, values: { lot } })}${
		params.print === true ? COMMIT_FIRST_PRINT_SUFFIX : ''
	}`
	return fillMessage({
		template: paths === undefined ? COMMIT_FIRST_LINES.unreadable : COMMIT_FIRST_LINES.uncommitted,
		values: { verb, lot, paths: (paths ?? []).join(', '), rerun: filledRerun, outcome },
	})
}

/** The same fact as a reason fragment (no verb prefix, no tail); undefined when committed. */
export function commitFirstReasonOf(params: { lot: string; worktree: string }): string | undefined {
	const paths = uncommittedPathsOf({ worktree: params.worktree })
	if (paths?.length === 0) return undefined
	return fillMessage({
		template:
			paths === undefined
				? COMMIT_FIRST_LINES.unreadableReason
				: COMMIT_FIRST_LINES.uncommittedReason,
		values: { lot: params.lot, paths: (paths ?? []).join(', ') },
	})
}
