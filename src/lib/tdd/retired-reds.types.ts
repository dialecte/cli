import type { RETIRED_STORE_KIND } from './retired-reds.constants.ts'

/** One line of the lot store's `retirements.jsonl` (append-only). */
export type RetiredRedLine = {
	kind: typeof RETIRED_STORE_KIND
	/** The package the lot's worktree root is, as accept lines write it. */
	package: string
	/** The `caseLabel` of the retired case. */
	case: string
	/** The `at` of the case's newest red receipt (shown). */
	redAt: string
	/** The `at` of the case's newest receipt of any kind: the cut. */
	through: string
	reason: string
	by: string
	/** When it was signed (shown, never compared). */
	at: string
}

/** A retirement as the readers see it. */
export type RetiredRed = Omit<RetiredRedLine, 'kind' | 'package'>
