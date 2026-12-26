import type { PrintAgent } from './print-agent.types.ts'

/** The print rows: not version-pinned, the live check prints the version of the command found. */
export const PRINT_AGENTS: readonly PrintAgent[] = [
	{ id: 'claude-print', command: 'claude', args: [], env: {}, profile: 'claude-code' },
]
