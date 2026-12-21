/** The line budget of a `lot status` text: `STATUS_MAX_LINES`, plus the session line, which has its own slot (CB1 D4). */
import { STATUS_MAX_LINES } from '../src/commands/lot-status.constants.ts'

/** The count of printed lines that are the session line (they start `session`). */
export function sessionLinesOf(lines: readonly string[]): number {
	return lines.filter((line) => line.startsWith('session')).length
}

/** The text holds at most `STATUS_MAX_LINES` lines plus one optional session line (one slot, never more). */
export function withinStatusLines(lines: readonly string[]): boolean {
	const session = sessionLinesOf(lines)

	return session <= 1 && lines.length <= STATUS_MAX_LINES + session
}
