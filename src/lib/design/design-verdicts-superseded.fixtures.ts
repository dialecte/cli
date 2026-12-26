/** What the review cases expect of a READY review that holds a key line below its opening lines: it is not read. */
import type { VerdictFile, VerdictRead } from './design.types.ts'

/** The verdict of a review that is not read, its first key line further down at `line`. */
export function notReadVerdict(params: { line: number }): NonNullable<VerdictRead['verdict']> {
	return {
		word: 'unrecognized',
		written: `not read (line ${params.line} is outside the opening lines)`,
	}
}

/** A standing case whose READY review is not read: it supersedes nothing, so every file of the case blocks. */
export function notRead<Row extends { files: VerdictFile[] }>(
	row: Row,
): Row & { state: 'blocked'; blocking: VerdictFile[]; ready: string[] } {
	return { ...row, state: 'blocked', blocking: row.files, ready: [] }
}
