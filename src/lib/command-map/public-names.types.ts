/** One registry name found in the prose of a page: its 1-based line and the registry name (lowercase) that matched. */
export type PageNameFinding = { line: number; name: string }

/** A half-open range of character offsets in a page. */
export type TextRange = { start: number; end: number }

/** The place a name was found in: its text, its offset in the page, and whether it is a code span (not a fenced block). */
export type NameContext = { text: string; offset: number; isCodeSpan: boolean }
