/** The verb a skip's signer and reason refusals name (`lot station skip --by ...`). */
export const SKIP_VERB = 'station skip'

/** The options `lot station skip` reads followed by a value, and its flags, without the dashes. */
export const SKIP_VALUE_OPTIONS: readonly string[] = ['step', 'round', 'by', 'reason']
export const SKIP_FLAGS: readonly string[] = ['json']

/**
 * The lines of `lot station skip` (NXT-1 D2): `{lot}` the lot's name, `{station}` the station named, `{place}` its
 * ` --step <n>` or ` --round <n>`, `{next}` and `{why}` the walk's next and its why.
 */
export const SKIP_LINES = {
	usage:
		'lot station skip: expected <id> skip <station> --step <n>|--round <n> --by <who> --reason <text> [--json]',
	notSkippable:
		'lot station skip: {station} is never skipped (only {skippable}): run it: nothing written',
	notNext:
		"lot station skip: {lot}'s next is {next} ({why}), not {station}{place}: a skip answers the walk's next station: nothing written",
	running:
		'lot station skip: {station} runs ({why}): a skip stands for a run not made; end it: {end}: nothing written',
	overLimit:
		'lot station skip: --reason holds {length} characters, over the limit of {limit}: nothing written',
	writeFailure: 'lot station skip: {lot}: {message}: nothing written',
	skipped: '{lot}: skipped {station}{place} (by {by}: {reason})',
} as const

/** The words the walk's next is named by in `notNext`: its station or check with its position, else its kind. */
export const SKIP_NEXT_NAMES = {
	station: '{station}{position}',
	check: 'the check {check}{position}',
	other: '{kind}',
} as const

/** The skippable stations joined in `notSkippable`. */
export const SKIPPABLE_SEPARATOR = ' and '
