/** A time before the test day's station events (10:00), and one after them. */
export const SESSION_EARLY = new Date('2026-11-09T09:00:00.000Z')
export const SESSION_LATE = new Date('2026-11-09T12:00:00.000Z')

/** The event kinds the session verbs write. */
export const SESSION_KINDS: readonly string[] = ['lot.session-started', 'lot.renew-due']

/** The envelope fields of an event that no row compares (ids, process, clock of the machine). */
export const ENVELOPE_FIELDS: readonly string[] = [
	'schema',
	'id',
	'pid',
	'cli',
	'simulated',
	'hostEvent',
]

/** The longest `--reason` a renewal takes. */
export const REASON_LIMIT = 200

/** The file the worktree of a due lot changes. */
export const DUE_FILE = 'x.ts'
