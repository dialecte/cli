/**
 * The lines of the refusal: the head of an end and of a commit (`headOther*` when the ledger is not the one the last end
 * read), one line per file, the route (`routeNoTree` when that end's tree is lost); `unread*` when a read the check needs
 * fails, `{problem}` that read's own words. `noCount`, `otherLedger`, `bothLost` and `noWorktree` say why a check could
 * not be made.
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
	noCount:
		'the end of run {run} ({at}) recorded no ledger count; test code changed after it: {files}',
	otherLedger: 'the tdd ledger is not the one the end of run {run} ({at}) read',
	bothLost: '{tree}, and the tdd ledger is not the one that end read',
	noWorktree: 'the worktree is gone',
	headOtherEnd:
		'{verb}: the {station} station of {lot} cannot end: the tdd ledger is not the one the end of run {run} ({at}) read, and test code changed after that end, with no test-writer station open:',
	headOtherCommit:
		'{verb}: the commit of {lot} is refused: the tdd ledger is not the one the end of run {run} ({at}) read, and test code changed after that end, with no test-writer station open:',
	routeOther:
		'route: put that ledger back, or undo each edit (a file reads as it was with `git show {tree}:<file>`; one it does not hold is new: take it out), {again}; to keep an edit, undo it, end this station, then make it again in a test-writer station',
	routeNoTree:
		'route: put each file back to the bytes its red froze (`git show HEAD:<file>` when they are committed), {again}; when nobody holds those bytes, move the tdd ledger aside, {again} (it goes on, and records that it was not checked), then put the ledger back',
} as const

/** `{again}` in a route: what is run once it is followed. */
export const FROZEN_EDIT_AGAIN = {
	end: 'end this station again',
	commit: 'commit again',
} as const
