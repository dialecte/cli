/** The reasons a person line is refused by its form, and the words that read it (`lineReadinessOf`). */

export const LINE_FORM_REASONS = {
	noCd: 'the line does not start with cd <absolute path> &&',
	manyCommands: 'more than one command',
	note: 'a note in the command',
	placeholder: 'a placeholder {word}',
	noFolder: 'the folder {path} does not exist',
	notApprove: 'not an approve line',
	notThisVerb: "the arguments are not lot {verb}'s",
} as const

/** The operator between the `cd` and the command. */
export const LINE_JOIN_OPERATOR = '&&'

/** A command operator left outside quotes once the join is taken out: a second command, or one with nothing after it. */
export const LINE_OPERATOR_PATTERN = /[&|;]/

/** The characters that open a note: a group or a comment. */
export const LINE_NOTE_CHARACTERS: readonly string[] = ['(', '#']

/** A word holding a placeholder such as `<who>`. */
export const LINE_PLACEHOLDER_PATTERN = /<[^<>]*>/
