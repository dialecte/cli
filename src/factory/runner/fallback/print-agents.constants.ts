import type { PrintAgent } from './print-agent.types.ts'

/**
 * The print rows: not version-pinned, each with a floor. The floor is the version whose bound on the file tools was
 * proved live, since the exemption of a read folder has no documented version.
 */
export const PRINT_AGENTS: readonly PrintAgent[] = [
	{
		id: 'claude-print',
		command: 'claude',
		args: [],
		env: {},
		profile: 'claude-code',
		minimumVersion: '2.1.347',
	},
]

/** The version each line of a `--version` answer starts with, when it starts with one. */
export const PRINT_VERSION_LINE = /^\d+\.\d+\.\d+\b/gmu

/** The silence after which the version question counts as unanswered. */
export const PRINT_VERSION_STALL_MILLISECONDS = 30_000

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
