/** Why a cleanup keeps something, and the text that says so. */

/**
 * What a keep is about, so a caller groups and compares keeps without reading their text:
 * - `lot`: the lot holds it (open, kept on purpose, damaged, gone from the store, not decided for an unsettled lot)
 * - `handover`: a pending or running hand-over, an entry neither committed nor abandoned
 * - `unlanded`: not landed, commits since the landing, work not in the base
 * - `lostWork`: the removal would lose commits
 * - `files`: the only copy of content (differs, no snapshot, held nowhere, embedded, gitlink, hidden, ignored files,
 *   declarations)
 * - `dirty`: uncommitted files, not proved to be the one reason
 * - `ownFiles`: uncommitted files are the one reason
 * - `inUse`: a process, a mutation run, run from inside, a rehearsal that runs
 * - `recent`: made too lately to be let go, its process gone
 * - `processesUnknown`: the processes cannot be listed
 * - `locked`: `git worktree lock`
 * - `link`: a link reaches it, or it is a link
 * - `branch`: a held or moved branch (base, main, stack, stash, checked out, detached, other branch, gone branch, HEAD
 *   moved, not matched, no commit of its own)
 * - `notTarget`: nothing there to close
 * - `unread`: a read of git, files or the host failed or is damaged, a lot commit not known, a thrown proof
 * - `failed`: an act, a move or a record write cannot be done or failed, not decided
 * - `leftInTrash`: a removal stopped in the trash
 * - `gone`: gone since the plan
 */
export type KeepKind =
	| 'lot'
	| 'handover'
	| 'unlanded'
	| 'lostWork'
	| 'files'
	| 'dirty'
	| 'ownFiles'
	| 'inUse'
	| 'recent'
	| 'processesUnknown'
	| 'locked'
	| 'link'
	| 'branch'
	| 'notTarget'
	| 'unread'
	| 'failed'
	| 'leftInTrash'
	| 'gone'

/** One keep: the line shown (`kept`) and its kind. */
export type Keep = { kept: string; keepKind: KeepKind }
