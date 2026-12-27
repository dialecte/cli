import ts from 'typescript'

/** A run's refusal of a file every case of which was skipped at this run, the source skipping not all of them. */
export const SKIPPED_AT_RUN_REASON =
	'every case was skipped at this run by a run-time condition, not by the source: make the cases run here (sync the data they read, set what their condition reads), then run it again; a skipped case proves nothing'

/** The identifiers that name a constant, not something a run decides. */
export const CONSTANT_GLOBALS: readonly string[] = ['undefined', 'NaN', 'Infinity']

/** The prefix operators that pass their operand's reach through: `!`, `-`, `+`, `~`. */
export const PASS_THROUGH_PREFIX_OPERATORS: readonly ts.PrefixUnaryOperator[] = [
	ts.SyntaxKind.ExclamationToken,
	ts.SyntaxKind.MinusToken,
	ts.SyntaxKind.PlusToken,
	ts.SyntaxKind.TildeToken,
]

/** The binary operators that do not pass their operands through: assignments (all of them) and the comma. */
export const NON_PASS_THROUGH_BINARY_OPERATORS: readonly ts.SyntaxKind[] = [
	ts.SyntaxKind.CommaToken,
	ts.SyntaxKind.EqualsToken,
	ts.SyntaxKind.PlusEqualsToken,
	ts.SyntaxKind.MinusEqualsToken,
	ts.SyntaxKind.AsteriskEqualsToken,
	ts.SyntaxKind.AsteriskAsteriskEqualsToken,
	ts.SyntaxKind.SlashEqualsToken,
	ts.SyntaxKind.PercentEqualsToken,
	ts.SyntaxKind.LessThanLessThanEqualsToken,
	ts.SyntaxKind.GreaterThanGreaterThanEqualsToken,
	ts.SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
	ts.SyntaxKind.AmpersandEqualsToken,
	ts.SyntaxKind.BarEqualsToken,
	ts.SyntaxKind.CaretEqualsToken,
	ts.SyntaxKind.BarBarEqualsToken,
	ts.SyntaxKind.AmpersandAmpersandEqualsToken,
	ts.SyntaxKind.QuestionQuestionEqualsToken,
]

/** The selection of a run with no name filter: every case is selected. */
export function everyCaseSelected(): boolean {
	return true
}
