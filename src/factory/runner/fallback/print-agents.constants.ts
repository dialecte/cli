import type { PrintAgent } from './print-agent.types.ts'

/** The print rows: not version-pinned. */
export const PRINT_AGENTS: readonly PrintAgent[] = [
	{ id: 'claude-print', command: 'claude', args: [], env: {}, profile: 'claude-code' },
]

/** The result line's usage fields, by token part. */
export const PRINT_USAGE_FIELDS = [
	['input', 'input_tokens'],
	['output', 'output_tokens'],
	['cacheRead', 'cache_read_input_tokens'],
	['cacheWrite', 'cache_creation_input_tokens'],
] as const

/** A print result line's text when the command asks for its sign-in; read on an error line only. */
export const PRINT_SIGN_IN_TEXT =
	/^Failed to authenticate\. |^Please run \/login · | · (?:Please run \/login|Sign in again)\b/u
