import {
	REVIEW_DESIGN_KEY,
	REVIEW_VERDICT_KEY,
	VERDICT_UNCLOSED_FENCE,
} from './design.constants.ts'

import type { VerdictRead } from './design.types.ts'

/** The key naming an older review file, by its sha256, that a READY review supersedes (compared in lower case). */
export const REVIEW_SUPERSEDES_KEY = 'supersedes'

/** The keys of the lines a review's opening lines are made of. */
export const REVIEW_OPENING_KEYS: readonly string[] = [
	REVIEW_DESIGN_KEY,
	REVIEW_VERDICT_KEY,
	REVIEW_SUPERSEDES_KEY,
]

/** Markup a space stands in for below the opening lines; a tag or link target holds no `<` or `(`, so it costs once. */
export const REVIEW_INLINE_MARKUP = /<\/?[a-z][^<>]*>|&#?\w+;|\]\([^()]*\)|\[[ x]?\]|~+/gi

/** What may stand before its first word: every non-letter, and a lettered or roman list mark. */
export const REVIEW_LEADING_NOISE = /^(?:[^a-z]|(?:[a-z]|[ivx]+)[.)](?=\s))+/i

/** Each key as a refusal prints it, by its compared form. */
export const REVIEW_PRINTED_KEYS: Readonly<Record<string, string>> = {
	[REVIEW_DESIGN_KEY]: 'Design',
	[REVIEW_VERDICT_KEY]: 'Verdict',
	[REVIEW_SUPERSEDES_KEY]: 'Supersedes',
}

/** The verdict as written of a review that is not read; `{line}` its first key line further down. */
export const VERDICT_NOT_READ = 'not read (line {line} is outside the opening lines)'

/** The verdict of a review that leaves a code fence open. */
export const OPEN_FENCE_VERDICT: NonNullable<VerdictRead['verdict']> = {
	word: 'unrecognized',
	written: VERDICT_UNCLOSED_FENCE,
	cause: 'open-fence',
}
