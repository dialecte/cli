/** A run's refusal of a file every case of which was skipped at this run, the source skipping not all of them. */
export const SKIPPED_AT_RUN_REASON =
	'every case was skipped at this run by a run-time condition, not by the source: make the cases run here (sync the data they read, set what their condition reads), then run it again; a skipped case proves nothing'

/** The identifiers that name a constant, not something a run decides. */
export const CONSTANT_GLOBALS: readonly string[] = ['undefined', 'NaN', 'Infinity']

/** The prefix operators that pass their operand's reach through, as their token text. */
export const PASS_THROUGH_PREFIX_OPERATORS: readonly string[] = ['!', '-', '+', '~']

/**
 * The binary operators that do not pass their operands through, as their token text: the comma and every assignment.
 * Text, not syntax kinds: the node reporter's entry imports these constants and must not load TypeScript.
 */
export const NON_PASS_THROUGH_BINARY_OPERATORS: readonly string[] = [
	',',
	'=',
	'+=',
	'-=',
	'*=',
	'**=',
	'/=',
	'%=',
	'<<=',
	'>>=',
	'>>>=',
	'&=',
	'|=',
	'^=',
	'||=',
	'&&=',
	'??=',
]

/** The selection of a run with no name filter: every case is selected. */
export function everyCaseSelected(): boolean {
	return true
}
