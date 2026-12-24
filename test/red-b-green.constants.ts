import { SUM_TEST_FILE } from './red-b-lot.constants.ts'
/**
 * The pins and parts of the rows of design RDB-1a step 3 (green never finishes an outdated red): the refusal text a
 * green gives, its summary, the helper chain and the second cases the rows add.
 */
import { BELOW_FOUR_EXPECTATION, BELOW_FOUR_TITLE } from './red-b-outdated.constants.ts'

import type { RedBFile } from './red-b-lot.types.ts'

/** The refusal of a case whose red a later red run outdated (`{at}` the run's time, `{files}` what it froze). */
export const RED_OUTDATED_PIN =
	'its red no longer proves its test code: a red run at {at} froze {files} after it; in a test-writer station (lot station {lot} start test-writer --step <n>): lot revised {quoted} <reason>, then tdd red judges it on the lot base (or records it revised when the base cannot run it)'

/** The summary of a green run. */
export const GREEN_SUMMARY = 'tdd green: {green} green, 0 unchanged, {refused} refused'

/** What `tdd red` prints for a case it keeps: one proven red (J14, G4), one proven green whose test code changed around it (J16, G6). */
export const KEPT_DETAIL = 'proven before (red)'
export const KEPT_AROUND_DETAIL = 'proven before (green)  flags: test code changed around it'

/** The second case of the lot-less rows: it reads only the helper (the helper at 3 makes it pass). */
export const NEW_CASE_TITLE = 'adds again'
export const NEW_CASE_EXPECTATION = 'expect(sum(2, 3)).toBe(expectedTotal() + 2)'
export const NEW_CASE_ID = `${SUM_TEST_FILE}::sum > ${NEW_CASE_TITLE}`

/** The cycle's file with the case that reads the helper alone (red at the lot's first run, passing once the helper holds 3). */
export const HELPER_ONLY_FILE: RedBFile = {
	file: SUM_TEST_FILE,
	cases: [{ title: BELOW_FOUR_TITLE, expectation: BELOW_FOUR_EXPECTATION }],
}

/** The 0731 shape in small: two cases red on the base once the helper holds 3, and one that passes there. */
export const THREE_CASE_FILE: RedBFile = {
	file: SUM_TEST_FILE,
	cases: [
		{ title: 'adds two numbers' },
		{ title: NEW_CASE_TITLE, expectation: NEW_CASE_EXPECTATION },
		{ title: BELOW_FOUR_TITLE, expectation: BELOW_FOUR_EXPECTATION },
	],
}

/** The helper of row 3.3: it reads the production, so the case that reads it alone fails on the base and passes at head. */
export const HELPER_SIX_MINUS_SUM =
	"import { sum } from '../src/sum.ts'\nexport function expectedTotal(): number {\n\treturn 6 - sum(1, 2)\n}\n"
/** What `stays below four` reads on the base with that helper. */
export const BELOW_FOUR_ON_BASE = 'assertion: expected false to be true'

/** The helper chain of row 3.8: the helper reads its total from a second helper. */
export const VALUES_FILE = 'test/sum-values.ts'
export const UNRELATED_FILE = 'test/unrelated.ts'
export const CHAIN_HELPER =
	"import { TOTAL } from './sum-values.ts'\nexport function expectedTotal(): number {\n\treturn TOTAL\n}\n"
export const VALUES_TOTAL_FOUR = 'export const TOTAL = 4\n'
export const VALUES_TOTAL_FOUR_EDITED = 'export const TOTAL = 2 * 2\n'
export const UNRELATED_TEXT = 'export const UNRELATED = 1\n'
export const UNRELATED_EDITED_TEXT = 'export const UNRELATED = 2\n'

/** The production hash an older judge's green carries (nothing reads it back but the judge of a new green). */
export const OLDER_JUDGE_PRODUCTION_HASH = 'older-judge-production'

/** The second case row 3.7 adds, the helper it extends, and the production that passes it. */
export const DIFFERENCE_TITLE = 'adds past four'
export const DIFFERENCE_ID = `${SUM_TEST_FILE}::sum > ${DIFFERENCE_TITLE}`
export const DIFFERENCE_EXPECTATION = 'expect(sum(5, 1)).toBe(expectedDifference())'
export const DIFFERENCE_IMPORT = "import { expectedDifference } from '../test/sum-expect.ts'"
export const HELPER_WITH_DIFFERENCE =
	'export function expectedTotal(): number {\n\treturn 3\n}\nexport function expectedDifference(): number {\n\treturn 7\n}\n'
export const SUM_PAST_FOUR =
	'export function sum(a: number, b: number): number {\n\treturn a > 4 ? a + b + 1 : a + b\n}\n'
