/**
 * The lines of the refusal: the head of an end and of a commit, one line per file, the route; `unread*` when the
 * worktree's package.json cannot be read, `{problem}` the manifest reader's sentence.
 */
export const FROZEN_EDIT_LINES = {
	headEnd:
		'{verb}: the {station} station of {lot} cannot end: test code a red froze or left open changed after the end of run {run} ({at}), with no test-writer station open:',
	headCommit:
		'{verb}: the commit of {lot} is refused: test code a red froze or left open changed after the end of run {run} ({at}), with no test-writer station open:',
	file: '  {state}: {file}',
	routeEnd:
		'route: (an uncommitted merge resolution: commit the merge first) undo each edit (a file reads as it was with `git show {tree}:<file>`), end this station again; to change a frozen test, run a test-writer station with `lot revised`',
	unreadEnd:
		'{verb}: the {station} station of {lot} cannot end: whether frozen test code changed is not known: {problem}',
	unreadCommit:
		'{verb}: the commit of {lot} is refused: whether frozen test code changed is not known: {problem}',
	unreadRouteEnd: 'route: repair what that line names, then end this station again',
	unreadRouteCommit: 'route: repair what that line names, then commit again',
	routeCommit:
		'route: undo each edit (a file reads as it was with `git show {tree}:<file>`), commit again; to change a frozen test, run a test-writer station with `lot revised`',
} as const
