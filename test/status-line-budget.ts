/** The line budget of a `lot status` text: `STATUS_MAX_LINES`, plus the session line and the local tests line, which each have their own slot (CB1 D4, CF-2). */
import { STATUS_MAX_LINES } from '../src/commands/lot-status.constants.ts'

/** The count of printed lines that are the session line (they start `session`). */
export function sessionLinesOf(lines: readonly string[]): number {
	return lines.filter((line) => line.startsWith('session')).length
}

/** The text holds at most `STATUS_MAX_LINES` lines plus one optional session line and one optional `local tests: ` line (one slot each, never more). */
export function withinStatusLines(lines: readonly string[]): boolean {
	const session = sessionLinesOf(lines)
	const localTests = lines.filter((line) => line.startsWith('local tests: ')).length

	return session <= 1 && localTests <= 1 && lines.length <= STATUS_MAX_LINES + session + localTests
}
