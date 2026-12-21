/** The texts of `orchestrate person-lines`; `{name}` placeholders are filled. */
export const PERSON_LINES_TEXTS = {
	header:
		'person queue {queue}: {open} open ({lines} {lineWord}, {questions} {questionWord}), {closed} closed, {damaged} damaged',
	nothingOpen: 'person queue {queue}: nothing open, {closed} closed, {damaged} damaged',
	fileRefused: 'person queue {queue}: {why}',
	noSuchFile: 'no such file',
	notShapeLine: 'line 1 is not a shape line',
	entry: '  {kind} {lot} · open since {since}',
	entryReady: ' · ready',
	entryRefused: ' · would refuse',
	entryUnchecked: ' · not checked ({why})',
	laneWide: 'lane',
	held: '    held: {text}',
	reason: '    reason: {reason}',
	body: '    {text}',
	damage: 'damage: line {line}: {message}',
} as const

/** The singular and plural words of the header counts. */
export const PERSON_LINES_WORDS = {
	line: ['line', 'lines'],
	question: ['question', 'questions'],
} as const

/** The version of the `--json` document. */
export const PERSON_LINES_JSON_SCHEMA = 1
