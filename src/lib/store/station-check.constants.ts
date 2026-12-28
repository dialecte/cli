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
	uncheckedSkills:
		'! {verb}: not checked: whether the skills of {worktree} follow this cli: {reason}',
	routeStart: 'route: repair what that line names, then run this start again',
	routePermission:
		'git may not read what it names: restore the permissions, then run the call again',
	routeMove:
		'git calls object {id} damaged and no branch, worktree, stash or index holds it: create {folder}/, move {file} to {folder}/{id}, then run the call again',
	routeLeave:
		'object {id} ({file}) is damaged and may be needed elsewhere: leave it, send this refusal to the person who runs the lots',
} as const

/** How many files a recorded reason names; the rest are counted, so that the event keeps within its line limit. */
export const UNCHECKED_FILES_SHOWN = 5

/** The last item of a list of files cut at `UNCHECKED_FILES_SHOWN`. */
export const UNCHECKED_FILES_MORE = 'and {count} more'
export const UNCHECKED_FILES_SEPARATOR = ', '

/** Where a damaged object nothing holds is moved, in the git folder every worktree shares. */
export const DAMAGED_OBJECTS_FOLDER = 'dialecte-damaged-objects'

/** Linux git also calls an object corrupt when it may only not read it. */
export const PERMISSION_DENIED_PATTERN = /Permission denied/

/** git could not open the object, so its words say nothing of the content. */
export const UNOPENED_OBJECT_PATTERN = /unable to open loose object/

/** Where git's words name the object: the groups of a match, joined, are its id. */
export const OBJECT_ID_PATTERNS = [
	/(?:loose object '?|unable to unpack )([0-9a-f]{40,64})/,
	/object file .*\/([0-9a-f]{2})\/([0-9a-f]{38,62}) is empty/,
]

/** git's words for a damaged object file. */
export const BROKEN_OBJECT_PATTERN =
	/object file .+ is empty|loose object .+ is corrupt|corrupt loose object|unable to unpack [0-9a-f]+ header/
