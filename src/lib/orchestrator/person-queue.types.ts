/** Why a line of the person queue, or the file itself, could not be read. */
export type PersonQueueDamageCode =
	| 'shape-missing'
	| 'shape-unknown'
	| 'queue-unreadable'
	| 'not-json'
	| 'not-object'
	| 'missing-field'
	| 'unknown-field'
	| 'invalid-field'

/** One damaged line, or one fault of the file (line 1 for a shape fault, 0 for an unreadable file). */
export type PersonQueueDamage = {
	/** The 1-based line of the file. */
	line: number
	code: PersonQueueDamageCode
	/** The field the fault names; none for a fault of the line or the file as a whole. */
	field?: string
	message: string
}

/** One entry still open after the fold: what waits on the person. */
export type PersonQueueEntry = {
	driver: string
	/** The lot id, or null for a lane-wide item. */
	lot: string | null
	kind: 'line' | 'question'
	text: string
	/** The time of the line that opened it (the first of the last unbroken run of open lines). */
	since: string
	/** The 1-based file lines folded into the entry. */
	lines: number[]
}

/** The open entries of one driver, in position order. */
export type PersonQueueDriver = {
	driver: string
	entries: PersonQueueEntry[]
}

/** What reading the queue file gives. */
export type PersonQueueRead = {
	/** `read`: the file was read, with no damage; `damaged`: a damaged line or a shape fault; `missing`: no file. */
	outcome: 'read' | 'damaged' | 'missing'
	open: number
	closed: number
	drivers: PersonQueueDriver[]
	damaged: PersonQueueDamage[]
}

/** One entry line of the queue file: the six fields, as written. */
export type PersonQueueLine = {
	driver: string
	/** The lot id, or null for a lane-wide item. */
	lot: string | null
	kind: 'line' | 'question'
	text: string
	state: 'open' | 'done' | 'withdrawn'
	/** ISO-8601 UTC. */
	time: string
}
