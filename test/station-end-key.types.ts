/** The fields a hand-written station start or end holds, over its envelope. */
export type KeyedFields = Record<string, unknown>

/** What `keyedRun` writes: one run of a station, its start and its end. */
export type KeyedRunParams = {
	run: string
	station: string
	/** The start's own fields; null writes no start (an end recorded alone). */
	start: KeyedFields | null
	/** The end's own fields. */
	end: KeyedFields
	startAt?: string
	endAt?: string
	/** The end's id (`ev-<run>-end` when left out). */
	endId?: string
	/** The lot the events name (the reopen tests' lot when left out). */
	lot?: string
}

/** The key field a station kind is paired by: the one its start names. */
export type EndKeyField = 'step' | 'round' | 'attempt'

/**
 * A station kind of the shape matrix (RND-1 section 5.0): S a step station, R a round station, K another station whose
 * start carries `--attempt 2`; the words that start it, the field its start holds and the value it holds.
 */
export type EndKind = {
	label: 'S' | 'R' | 'K'
	station: string
	/** The words after `start <station>` of its start. */
	startWords: string[]
	/** The same without the key field a K start holds (an S or R start holds none else). */
	bareStartWords: string[]
	field: EndKeyField
	value: number
	/** Another value of that field: an end naming it is not its start's. */
	other: number
	/** A verdict of the station's row other than the one every end gives (`END_VERDICT`). */
	otherVerdict: string
	/** The key of the start, and of a start with no attempt. */
	key: Record<string, number>
}

/** What one `lot station` call answered, read as the row compares it. */
export type EndCall = {
	exitCode: number
	output: string
	/** `recorded` of the JSON answer: new | already; undefined for a refusal. */
	recorded: string | undefined
	run: string | undefined
}
