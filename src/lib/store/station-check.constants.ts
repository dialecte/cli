/** Why the comparison with the last end could not be made; `{run}` and `{at}` name that end. */
export const LAST_END_LINES = {
	noTree: 'the end of run {run} ({at}) recorded no tree',
	treeGone: 'git no longer holds the tree of the end of run {run} ({at})',
	damagedEvents: '{count} line(s) of events.jsonl cannot be read, one of them may be the last end',
} as const

/** The lines of a station check that could not be made: the refusal of a failed read, the `!` line of what is left unchecked. */
export const STATION_CHECK_LINES = {
	unreadStart:
		'{verb}: the {station} station of {lot} cannot start: a read its checks need failed: {problem}',
	unreadState:
		'{verb}: the {station} station of {lot} cannot end: the state it hands over cannot be read: {problem}',
	uncheckedEnd:
		'! {verb}: not checked: whether frozen test code changed before this end: {reason}; later checks start from this end',
	uncheckedTree:
		'! {verb}: not checked: whether test code or production changed after the last end, outside any station: {reason}',
	uncheckedCommit:
		'! {verb}: not checked: whether frozen test code changed since the last station end: {reason}',
	routeStart: 'route: repair what that line names, then run this start again',
	routeObject:
		'an object git calls empty or corrupt cannot be repaired: remove its file, then run the call again',
} as const

/** How many files a recorded reason names; the rest are counted, so that the event keeps within its line limit. */
export const UNCHECKED_FILES_SHOWN = 5

/** The last item of a list of files cut at `UNCHECKED_FILES_SHOWN`. */
export const UNCHECKED_FILES_MORE = 'and {count} more'
export const UNCHECKED_FILES_SEPARATOR = ', '

/** git's words for an object file that no repair brings back. */
export const BROKEN_OBJECT_PATTERN =
	/object file .+ is empty|loose object .+ is corrupt|corrupt loose object|unable to unpack [0-9a-f]+ header/
