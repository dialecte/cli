/**
 * The pins of the cycle test of design RDB-1a step 4: the lines each verb prints along the one lot, the second
 * helper texts of the refusals that stay, and the parts the command map notes carry.
 */
import { OBJECT_IS_SUFFIX } from './red-b-lot.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from './test-timing.constants.ts'

/** What the implementer's `sum` gives against the helper's wrong total (the refused green of phase 2). */
export const STILL_FAILS_DETAIL = `still fails: assertion: expected 3 to be 4${OBJECT_IS_SUFFIX}`
/** What the first red says: the base's wrong `sum(1, 2)` against the helper's total. */
export const FIRST_RED_DETAIL = `assertion: expected -1 to be 4${OBJECT_IS_SUFFIX}`

/** What the base's wrong `sum(1, 2)` gives against the corrected helper's total. */
export const RED_ON_BASE_ASSERTION = `assertion: expected -1 to be 3${OBJECT_IS_SUFFIX}`

/** The case's own call rewritten (its case hash changes) and still passing at head. */
export const EDITED_EXPECTATION = 'expect(sum(1, 2)).toBe(3)'
export const CHANGED_AND_PASSES_DETAIL =
	'its test changed since its receipt and it passes: this test proves nothing yet'

/** The helper edited twice more without changing what it returns. */
export const HELPER_TOTAL_ONE_PLUS_TWO =
	'export function expectedTotal(): number {\n\treturn 1 + 2\n}\n'
export const HELPER_TOTAL_TWO_PLUS_ONE =
	'export function expectedTotal(): number {\n\treturn 2 + 1\n}\n'

/** The flags of the cycle's case once judged on the base, as the status line carries them. */
export const RED_ON_BASE_STATUS_FLAGS = 'flags: red on base'
/** The flag of a green whose test code changed around it. */
export const KEPT_AROUND_FLAG = 'proven before (green)  flags: test code changed around it'

/** The reason of the revised entry naming the test file (C9b), apart from the helper entry's reason. */
export const TEST_FILE_REVISION_REASON = 'the test file moved with the helper'

/** The command-map notes of the cycle (design step 4, row C10): the part each note carries. */
export const RED_NOTE_COVERED_PART =
	"a red case whose own test call is unchanged and whose test file or imported test code changed since its red (or a later red run froze such a change), with no green: with a revised file or glob entry naming its file or a changed file, it runs once on the lot base with the run's other base cases (red there: a red flagged red on base; else refused); without one, refused naming the changed files"
export const GREEN_NOTE_PARTS = ['its red no longer proves its test code']
export const REVISED_NOTE_PARTS = [
	'then tdd red judges it on the lot base',
	'records it revised',
	'its file or a changed file',
]

/** The cycle runs a dozen verbs of one lot in one case: three scenarios' worth of starts. */
export const CYCLE_TIMEOUT = 3 * LOT_TDD_SCENARIO_TIMEOUT
