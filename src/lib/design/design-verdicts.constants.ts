import { REVIEW_DESIGN_KEY, REVIEW_VERDICT_KEY } from './design.constants.ts'

/** The key naming an older review file, by its sha256, that a READY review supersedes (compared in lower case). */
export const REVIEW_SUPERSEDES_KEY = 'supersedes'

/** The keys of the lines a review's opening lines are made of. */
export const REVIEW_OPENING_KEYS: readonly string[] = [
	REVIEW_DESIGN_KEY,
	REVIEW_VERDICT_KEY,
	REVIEW_SUPERSEDES_KEY,
]
