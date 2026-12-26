import type { KeepKind } from './keep.types.ts'
import type { SweepKind } from './sweep-settled.types.ts'

/** How long a sweep may still start a host read, in milliseconds. */
export const SWEEP_TIME_BOX_MS = 30_000

/** How long after its landing a lot is left to the lane that owns it, in minutes. */
export const SWEEP_GRACE_MINUTES = 10

/** The pid lock of a sweep, at the root of the lot store. */
export const SWEEP_LOCK_FILE = 'sweep.lock'

/** The labels of the sweep's own reasons, in the order the summary line lists them, before the keep labels. */
export const SWEEP_KIND_LABELS: Readonly<Record<SweepKind, string>> = {
	notSettled: 'not settled',
	hostUnread: 'host unread',
	staleRegistration: 'stale registration',
	unreadable: 'unreadable',
	repositoryGone: 'repository gone',
}

/** The labels of the kinds an item is kept under, in the order the summary line lists them. */
export const SWEEP_KEEP_LABELS: Readonly<Record<KeepKind, string>> = {
	lot: 'lot held',
	handover: 'hand-over',
	unlanded: 'not landed',
	lostWork: 'would lose commits',
	files: 'only copy',
	dirty: 'uncommitted',
	ownFiles: 'uncommitted only',
	inUse: 'in use',
	recent: 'recent',
	processesUnknown: 'processes unknown',
	locked: 'locked',
	link: 'linked',
	branch: 'branch held',
	notTarget: 'nothing to close',
	unread: 'not read',
	failed: 'failed',
	leftInTrash: 'left in trash',
	gone: 'gone',
}

/** The summary line of a sweep; `{...}` filled, `{n}` the lots counted in `{c}` or `{m}`. */
export const SWEEP_LINE =
	'swept {n} settled lots: closed {c}, kept {m} ({reasons}), outside the engine {o}'

/** The summary line of a sweep that closed everything it reached; `{...}` filled. */
export const SWEEP_LINE_NONE_KEPT =
	'swept {n} settled lots: closed {c}, kept 0, outside the engine {o}'

/** The line of the worktrees made outside the engine; `{k}` their count. */
export const SWEEP_OUTSIDE_LINE =
	'outside the engine: {k} worktrees; dialecte worktree prune lists each one with its proof'

/** Why a lot whose records the store cannot read is left; `{lotFolder}` its folder. */
export const SWEEP_LEFT_REASON = 'unreadable: {lotFolder}'

/** The line of a lot left, after the summary line; `{...}` filled. */
export const SWEEP_LEFT_LINE = '{lot}: {reason}'

/** The line of a sweep whose reclaim of the kept worktrees failed, what it closed standing; `{message}` the failure. */
export const SWEEP_RECLAIM_FAILED =
	'sweep: the node_modules of the kept worktrees were not reclaimed: {message}'

/** The line of the outside worktrees not counted, the verb going on; `{message}` the failure. */
export const SWEEP_OUTSIDE_FAILED =
	'sweep: the worktrees outside the engine were not counted: {message}'

/** The summary line's `{o}` when the outside worktrees were not counted. */
export const SWEEP_OUTSIDE_NOT_COUNTED = 'not counted'

/** What a sweep answers when another one holds the lock; `{n}` its pid. */
export const SWEEP_SKIPPED = 'sweep: another sweep runs (pid {n})'

/** What a sweep that failed prints, the verb going on; `{message}` the failure. */
export const SWEEP_FAILED = 'sweep: {message}'

/** One reason's count in the summary line. */
export const SWEEP_REASON_COUNT = '{count} {reason}'

/** What separates the counts of the summary line: the sweep's own labels, then the keep labels. */
export const SWEEP_REASON_SEPARATOR = ', '
