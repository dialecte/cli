import type { FenceLine, OpenFence, VerdictRead } from './design.types.ts'

/** One key line of a review: its key in lower case, its value without emphasis, its line number from 1. */
export type ReviewKeyLine = { key: string; value: string; number: number }

/** A review's lines: the key lines of its opening lines, those further down, and whether a code fence is left open. */
export type ReviewLines = { opening: ReviewKeyLine[]; below: ReviewKeyLine[]; openFence: boolean }

/** A review read: its verdict, and the first key line further down when that line keeps it from being read. */
export type ReviewReading = { verdict: VerdictRead['verdict']; misplaced?: ReviewKeyLine }

/** The key line a review is not read for, as a refusal names it. */
export type MisplacedLine = { key: string; line: number }

/** A review line's key and value, its place aside. */
export type ReviewKeyValue = Pick<ReviewKeyLine, 'key' | 'value'>

/** The fence open before a line, and that line as a fence reads it. */
export type FenceStep = { fence: OpenFence | undefined; line: FenceLine }
