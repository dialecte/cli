import { UNCHECKED_FILES_MORE } from './station-check.constants.ts'

import type { FrozenEditFile } from './frozen-edit-refusal.types.ts'

/** The lines of the station-issues check: the refusal, why it could not be made, and the failed read. */
export const STATION_ISSUES_LINES = {
	head: '{verb}: the {station} station of {lot} wrote files it may not write since its start (run {run}, tree {tree}):',
	file: '  {kind} {file}',
	routeStubWriter:
		"route: production is the implementer's: a file you changed reads as it was at the start with `git show {tree}:./<file>` (resolved from the package root), a file you added moves out of the worktree; the test-writer writes only stubs (a new function, method or class whose body is `throw new Error('not implemented: <name>')`) and types",
	routeImplementer:
		"route: test code is the test-writer's: undo the change (`git show {tree}:./<file>`; a new file moves out), end this station and start the test-writer",
	routeReviewer:
		'route: a review station writes nothing: undo the change (`git show {tree}:./<file>`) and report it as a finding',
	routeHelper: 'route: a test helper belongs in `test/`: move it there',
	merge:
		'files a merge brought in are not yours to undo: go back to before that merge, end this station, then merge between stations',
	generator:
		"a file the gate's own generators wrote is not counted; a gate still running may have written one: wait for its end, then run this call again",
	noStartTree: 'the start of run {run} ({at}) recorded no tree',
	startTreeGone: 'git no longer holds the tree of the start of run {run} ({at})',
	midMerge: 'a merge or a rebase is in progress in the worktree',
	changedSince: 'changed since the end of run {run} ({at}), maybe before the start: {files}',
	closed: 'changed between two recorded starts, can no longer be undone: {files}',
	packageBelow: 'in a package below the worktree top: its settings are not read: {folders}',
	textGone: 'git no longer holds the text the station started with of: {files}',
	more: `, ${UNCHECKED_FILES_MORE}`,
	unread:
		'{verb}: whether the {station} station of {lot} wrote only what it may is not known: {problem}',
	unreadRoute: 'route: repair what that line names, then run this call again',
	unnamedStation: 'running',
	unchecked:
		'! {verb}: not checked: whether the {station} station of {lot} wrote only what it may: {reason}',
} as const

/** How the reasons of one unchecked answer are joined. */
export const REASONS_SEPARATOR = '; '

/** Every state a file line of a frozen-test refusal may hold. */
export const FROZEN_FILE_STATES: readonly FrozenEditFile['state'][] = ['frozen', 'open', 'changed']
