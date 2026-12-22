import type { MERGE_ROLES } from './merge-into.constants.ts'

/** What a land merges into a lot, in the words the merge message names it by (`MERGE_ROLES`). */
export type MergeRole = (typeof MERGE_ROLES)[keyof typeof MERGE_ROLES]

/** A merge of `tip` into the lot checked out in `worktree`. */
export type MergeIntoParams = {
	/** The lot's worktree, its branch checked out. */
	worktree: string
	/** The commit or ref merged into the lot. */
	tip: string
	/** What `tip` is, as the merge message names it. */
	role: MergeRole
}

/**
 * How a merge into a lot ended: `done` with the merge commit; `conflict` with the unmerged files, the merge undone;
 * `notUndone` when the merge stopped and could not be undone (the worktree is mid-merge), with git's reason; `failed`
 * with git's reason, the merge undone.
 */
export type MergeIntoAnswer =
	| { kind: 'done'; head: string }
	| { kind: 'conflict'; files: string[] }
	| { kind: 'notUndone'; files: string[]; reason: string }
	| { kind: 'failed'; reason: string }
