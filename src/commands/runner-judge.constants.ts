/** The folder of the package that holds the shipped judgement kinds, and the ending of a kind's file. */
export const KINDS_FOLDER = 'kinds'
export const KIND_FILE_EXTENSION = '.md'

/** A judged file may hold at most this many bytes (about 100 000 tokens). */
export const JUDGED_FILE_MAX_BYTES = 400_000

/** Why a file cannot be judged. */
export const JUDGED_FILE_FAULTS = {
	unreadable: 'it cannot be read',
	empty: 'it is empty',
	notText: 'it is not a text file',
	tooLarge: `it is over ${JUDGED_FILE_MAX_BYTES} bytes`,
} as const

/** The lines `runner judge` prints; each `{name}` is filled. */
export const JUDGEMENT_LINES = {
	/** Said on standard error once the session is open. */
	started:
		'runner: judgement {kind} started, session {session} on {agentPin} (tier {tier}, model {model})',
	header: 'Facts of {file} ({fileHash}), read against {repository} at {head}{changed}',
	changed: ', with local changes',
	counts:
		'{total} claims: {holds} hold, {absent} absent as said, {differs} differ, {notFound} not found, {unproven} unproven',
	claim: '- line {line}, {result}: {claim}: {said}{place}',
	place: ' ({at})',
	noAnswer: 'No answer: {why}',
	/** Said on standard error beside the started line. */
	startNotRecorded: 'runner: the start of this judgement is not recorded: {why}',
	notRecorded: 'This run is not recorded: {why}',
	approvesNothing: 'A check of facts, not a review: it approves nothing.',
	looksRefused:
		'{count} reads or searches of the agent were refused: what it did not find is unproven',
	answerRefused: 'A first answer was refused: {faults}',
	cost: 'Checked by {kind} ({kindHash}): tier {tier}, model {model}, tokens {tokens} ({exactness}), {seconds} s',
} as const

/** How a listed claim names what the engine takes it for; what holds and what is absent as said are only counted. */
export const LISTED_RESULT_WORDS = {
	differs: 'differs',
	'not-found': 'not found',
	unproven: 'unproven',
} as const

/** Why the engine takes a claim as unproven; a claim that found nothing gives its note instead. */
export const UNPROVEN_REASONS = {
	noSuchLine: 'the design has no such line',
	noPlace: 'no place was named',
	placeOutside: 'the place named is not in the repository',
	notAPlace: 'the place named is not a file and a line',
} as const

/** What stands between two faults on one line. */
export const FAULT_SEPARATOR = '; '

/** A line break in a text that is not the runner's: it becomes a space, so the text starts no line. */
export const LINE_BREAK_PATTERN = /\r\n|\r|\n/gu

/** How many characters of the head and of the kind's hash a line shows. */
export const SHORT_HASH_LENGTH = 12

export const JUDGEMENT_DURATION_DECIMALS = 1
