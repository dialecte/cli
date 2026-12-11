/** The commit-first precondition: the lines it prints, `{…}` placeholders filled. */
import type { CommitFirstVerb } from './uncommitted.types.ts'

/** The characters before the path in a `git status --porcelain=v1` entry: two status letters and a space. */
export const STATUS_ENTRY_PREFIX_LENGTH = 3

export const COMMIT_FIRST_LINES = {
	uncommitted:
		"lot {verb}: {lot}'s worktree holds uncommitted changes: {paths}: commit them through the hook, or remove them, then run {rerun} again: {outcome}",
	unreadable:
		"lot {verb}: {lot}'s worktree cannot be read by git, so its uncommitted changes are unknown: restore it, then run {rerun} again: {outcome}",
	uncommittedReason:
		"{lot}'s worktree holds uncommitted changes: {paths}: commit them through the hook, or remove them",
	unreadableReason:
		"{lot}'s worktree cannot be read by git, so its uncommitted changes are unknown: restore it",
} as const

/**
 * What each verb re-runs (a `{lot}` template) and what it left undone; the describe re-run takes the print suffix when
 * given.
 */
export const COMMIT_FIRST_VERBS = {
	land: { rerun: 'dialecte lot land {lot}', outcome: 'nothing pushed' },
	describe: { rerun: 'dialecte lot describe {lot}', outcome: 'nothing sent' },
	approve: { rerun: 'dialecte lot approve {lot} --by <who>', outcome: 'nothing approved' },
} as const satisfies Record<CommitFirstVerb, { rerun: string; outcome: string }>

/** Appended to the describe re-run when the invocation held `--print`. */
export const COMMIT_FIRST_PRINT_SUFFIX = ' --print'
