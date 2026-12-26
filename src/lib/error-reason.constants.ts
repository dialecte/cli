import type { QuotingError } from './error-reason.types.ts'

/** The parsers' errors that quote the text they read; any other message is kept. */
export const QUOTING_ERRORS: readonly QuotingError[] = [
	{
		name: 'SyntaxError',
		message: /(?:is not valid JSON|JSON input|JSON at position \d+[^\n]*)$/,
		text: 'JSON syntax error',
	},
	{
		name: 'SyntaxError',
		message: /^Invalid regular expression: /,
		text: 'not a valid regular expression',
	},
	{ name: 'YAMLParseError', message: /^/, text: 'YAML syntax error' },
	{ name: 'ReferenceError', message: /^Unresolved alias /, text: 'YAML alias not set' },
]

/** Where a parser's message says the fault is, ending its line. */
export const PARSE_PLACE_PATTERN =
	/ at (?:position \d+(?: \(line \d+ column \d+\))?|line \d+, column \d+)(?=:?(?:\n|$))/
