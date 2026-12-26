/** The line a held permission request prints; each `{name}` is filled, every value escaped. */
export const HELD_LINE =
	'? runner: permission {request} held ({kind}): {what}: answer with dialecte runner answer {session} {request} allow|reject'

/** What the held line says of a request that names a command, after its title. */
export const HELD_COMMAND_PART = ', command: {command}'

/** The kind a request names none of. */
export const HELD_UNKNOWN_KIND = 'unknown'
