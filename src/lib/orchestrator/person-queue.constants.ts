/** The shape the queue file's first line names, and the field names its entries hold, in file order. */
export const PERSON_QUEUE_SHAPE = 'person-queue/1'
export const PERSON_QUEUE_FIELDS: readonly string[] = [
	'driver',
	'lot',
	'kind',
	'text',
	'state',
	'time',
]

/** The values `kind` and `state` take. */
export const PERSON_QUEUE_KINDS: readonly string[] = ['line', 'question']
export const PERSON_QUEUE_STATES: readonly string[] = ['open', 'done', 'withdrawn']

/** An ISO-8601 UTC time: `YYYY-MM-DDTHH:MM:SS`, an optional fraction, `Z`. */
export const PERSON_QUEUE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/

/** The messages of a damaged line, a shape fault or an unreadable file; `{field}`, `{shape}` and `{code}` are filled. */
export const PERSON_QUEUE_MESSAGES = {
	shapeMissing: 'not a shape line',
	shapeUnknown: 'shape {shape} is not person-queue/1: upgrade the cli',
	shapeFields: 'the shape line names other fields: upgrade the cli',
	unreadable: 'cannot be read: {code}',
	notJson: 'not valid JSON',
	notObject: 'not a JSON object',
	missingField: 'missing field {field}',
	unknownField: 'unknown field {field}',
	invalidField: 'invalid field {field}',
} as const

/** The line number a fault of the file as a whole carries (an unreadable file has no line). */
export const PERSON_QUEUE_FILE_LINE = 0
