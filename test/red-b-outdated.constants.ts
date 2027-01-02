/**
 * The pins and parts of the rows of design RDB-1a step 2 (the outdated red in the judge, the cases that stay refused,
 * the used entries): a second case that passes on the base, the summaries `tdd red` prints, the refusals that stay.
 */
import { SUM_TEST_FILE } from './red-b-lot.constants.ts'

import type { RedBFile } from './red-b-lot.types.ts'

/** One day, the step between the times the runs of a row are dated (each run is its own `at`). */
export const RUN_STEP_MS = 86_400_000

/** The second case of a file: it reads only the helper, so it fails at its red (the helper holds 4) and passes at head and on the base once the helper holds 3. */
export const BELOW_FOUR_TITLE = 'stays below four'
export const BELOW_FOUR_EXPECTATION = 'expect(expectedTotal() < 4).toBe(true)'
export const BELOW_FOUR_ID = `${SUM_TEST_FILE}::sum > ${BELOW_FOUR_TITLE}`

/** The cycle's file with the case that is red on the base (J1) and the one that passes there (J4). */
export const TWO_CASE_FILE: RedBFile = {
	file: SUM_TEST_FILE,
	cases: [
		{ title: 'adds two numbers' },
		{ title: BELOW_FOUR_TITLE, expectation: BELOW_FOUR_EXPECTATION },
	],
}

/** The summary of a red run: `{red}` reds, `{refused}` refusals, then the files it froze. */
export const FROZEN_SUMMARY =
	'tdd red: {red} red, 0 unchanged, 0 kept, 0 accepted, 0 revised, {refused} refused; frozen: {files}'

/** The two lines `tdd green` prints when a helper changed since the last red run and nothing froze it. */
export const GREEN_HELPER_REFUSAL =
	'tdd green: test code changed since the last red run: {helper} - tests are frozen after red; go back to the test station'
export const GREEN_HELPER_POINTER =
	'if only accepted or unchanged cases depend on such a helper, no red freezes it on its own: dialecte tdd status names its route'

/** The refusal of a case that passes after its green and its second red (J10): `{files}` the changed test code, `{lot}` the lot, `{quoted}` the case. */
export const AFTER_GREEN_PIN =
	'test code changed since its red, after its green, and it passes ({files}): in a test-writer station (lot station {lot} start test-writer --step <n>): lot revised {quoted} <reason>, then tdd red judges it on the lot base (or records it revised when the base cannot run it)'
export const AFTER_GREEN_REASON = 'test code changed since its red, after its green, and it passes'

/** The production of J10's lot: its case passes with the helper at 4, so `tdd green` records it. */
export const SUM_PLUS_ONE =
	'export function sum(a: number, b: number): number {\n\treturn a + b + 1\n}\n'
/** The helper edited so the case still passes. */
export const HELPER_EDITED = 'export function expectedTotal(): number {\n\treturn 2 * 2\n}\n'
/** A helper that reads the production, so the case passes on the base too. */
export const HELPER_READS_SUM =
	"import { sum } from '../src/sum.ts'\nexport function expectedTotal(): number {\n\treturn sum(1, 2)\n}\n"
/** The helper after the case's second red: it holds a total the case fails against. */
export const HELPER_TOTAL_FIVE = 'export function expectedTotal(): number {\n\treturn 5\n}\n'
