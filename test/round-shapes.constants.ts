/** The shared shapes of the review-round store lots (RRV-1 design D4): the cap they run under and the done step. */
import type { Move } from './station-records-workspace.types.ts'

/** The cap of effort high. */
export const CAP = 3

/** Step 1 done: its test, red, reviewed, its production and its claim, a whole green. */
export const STEP_ONE: Move[] = [
	{ station: 'test-writer', step: 1 },
	{ check: 'tdd-red' },
	{ station: 'test-reviewer', step: 1, verdict: 'approve' },
	{ station: 'implementer', step: 1 },
	{ check: 'tdd-green' },
]
