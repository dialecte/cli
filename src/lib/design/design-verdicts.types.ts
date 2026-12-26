/** A review's `key: value` line outside its fences, whether a quote marker led it and whether no whitespace did. */
export type ReviewLine = { key: string; value: string; quoted: boolean; atMargin: boolean }

/** A review's lines as read, and whether a code fence is left open at its end. */
export type ReviewLines = { lines: ReviewLine[]; openFence: boolean }
