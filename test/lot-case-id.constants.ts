/** The cases, files and times the lot case-id rows (design CID-1 step 3) build their lots from. */
import { LOT_FILE_TEST } from './accept-standing-lot.constants.ts'

/** A case whose title holds a straight quote, passing on the base: the curly-quoted rows write it with `’`. */
export const QUOTED_CALL = `\tit("two plus two's double → eight", () => { expect(add(4, 4)).toBe(8) })`
export const QUOTED_CASE = `${LOT_FILE_TEST}::add > two plus two's double → eight`
export const CURLY_QUOTED_CASE = QUOTED_CASE.replace("'", '\u{2019}')

/** A second case whose title holds a straight quote, passing on the base: the one a person accepts. */
export const OTHER_QUOTED_CALL = `\tit("three plus three's double → twelve", () => { expect(add(6, 6)).toBe(12) })`
export const OTHER_QUOTED_CASE = `${LOT_FILE_TEST}::add > three plus three's double → twelve`
export const CURLY_OTHER_QUOTED_CASE = OTHER_QUOTED_CASE.replace("'", '\u{2019}')

/** A case whose title is longer than the runner's default cut, red on the buggy production. */
export const LONG_CALL =
	"\tit('minus one plus two → one, whichever operand carries the minus sign', () => { expect(add(-1, 2)).toBe(1) })"
export const LONG_CASE = `${LOT_FILE_TEST}::add > minus one plus two → one, whichever operand carries the minus sign`
/** That case's id cut as the runner cut long titles: its first part, then an ellipsis. */
export const CUT_CASE = `${LOT_FILE_TEST}::add > minus one plus two → one, whichever operand…`

/** A test file the lot's base holds and its change leaves alone. */
export const UNCHANGED_FILE = 'src/dataflow/twice.test.ts'
export const UNCHANGED_CASE = `${UNCHANGED_FILE}::twice > two twice → four`
export const UNCHANGED_TEST = [
	"import { describe, expect, it } from 'vitest'",
	"describe('twice', () => {",
	"\tit('two twice → four', () => { expect(2 * 2).toBe(4) })",
	'})',
	'',
].join('\n')

/** One named project running every test file, so a label carries ` [unit]`. */
export const ONE_PROJECT_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	"export default defineConfig({ test: { projects: [{ test: { name: 'unit', include: ['src/**/*.test.ts'] } }] } })",
	'',
].join('\n')

export const CASE_ID_REASON = 'the case id names the case'
/** After the lot's `tdd red` (`TDD_NOW`): the test-writer station starts, then the verb runs. */
export const TEST_WRITER_START = new Date('2026-11-24T10:05:00.000Z')
export const VERB_AT = new Date('2026-11-24T10:10:00.000Z')
