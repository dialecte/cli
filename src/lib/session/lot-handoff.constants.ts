/** The words of a hand-off: the option's faults, the answer's line and the store's failures. */

/** What an end with `--handoff` did with its record. */
export const HANDOFF_OUTCOMES = {
	recorded: 'recorded',
	already: 'already',
	replaced: 'replaced',
} as const

export type HandoffOutcome = (typeof HANDOFF_OUTCOMES)[keyof typeof HANDOFF_OUTCOMES]

/** The keys of the caller's file, and of each of its `left` entries. */
export const HANDOFF_FILE_KEYS: readonly string[] = ['summary', 'left']
export const HANDOFF_ENTRY_KEYS: readonly string[] = ['text', 'at']

/** The role a hand-off is written on behalf of. */
export const HANDOFF_ON_BEHALF_OF = 'role:lot-session'

export const HANDOFF_LINES = {
	line: 'hand-off: {outcome}',
	newer: 'a newer cli wrote a record not shown',
	unreadableFile: '--handoff: cannot read {file} ({code})',
	notJson: '--handoff: {file} is not JSON',
	notObject: '--handoff: {file} is not a JSON object',
	missing: '--handoff: {field}: missing',
	unknownKey: '--handoff: {field}: unknown key',
	notText: '--handoff: {field}: not a text',
	notList: '--handoff: {field}: not a list',
	notEntry: '--handoff: {field}: not an object',
	onStart: '--handoff: only an end takes it',
	simulated: '--handoff: a simulated lot records no hand-off',
	unnameable: "--handoff: this lot's id cannot name a record stream",
	refused: '--handoff: {field}: {why}',
	station: '--handoff: station {station}: public text: {label}',
	pathHint: ' (put a path in left[].at)',
	tooLarge: '--handoff: the note makes a record {why}',
	damaged: 'record {id}: {field}: {why}',
	failed: '{verb}: the hand-off could not be recorded: {why}',
	notEnded: 'the station is not ended',
	again: 'run the same command again',
} as const

/** A `www.` host written without a scheme, which `at` refuses; a file named `www` stays one. */
export const HANDOFF_LINK_PATTERN = /\bwww\.[\w-]+\.\w/i

export const HANDOFF_LINK_LABEL = 'link'

/** The start of the field of a fault that is the caller's: the rest names the field of the file. */
export const HANDOFF_BODY_FIELD = 'body.'
