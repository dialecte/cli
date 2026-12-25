/**
 * The texts of the rows where the lot base cannot run a case because the lot adds a module its test imports
 * (B1-B12): the added module, and the test files that read it. Each is a whole document.
 */

/** The module the lot adds: absent on the base, so a test file importing it cannot load there. */
export const ADDED_MODULE = 'src/total.ts'
export const ADDED_MODULE_TEXT = 'export const TOTAL = 3\n'

/** B3: a new vitest file over `add` whose expectation reads the added module's export. */
export const ADD_READING_ADDED_MODULE_TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { TOTAL } from './total.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(add(1, 2)).toBe(TOTAL)',
	'\t})',
	'})',
	'',
].join('\n')

/** B4b: a side-effect module the lot adds, imported next to `add` and the added module's `TOTAL`. */
export const SETUP_MODULE = 'src/setup.ts'
export const SETUP_MODULE_TEXT = 'export const READY = true\n'
export const ADD_READING_TWO_ADDED_MODULES_TEST_TEXT = [
	"import { add } from './add.ts'",
	"import './setup.ts'",
	"import { TOTAL } from './total.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(add(1, 2)).toBe(TOTAL)',
	'\t})',
	'})',
	'',
].join('\n')

/** B11: the `sum` case's call rewritten after its red to read the added module's export. */
export const SUM_IMPORT_OF_ADDED_MODULE = "import { TOTAL } from './total.ts'"
export const SUM_READING_ADDED_MODULE = 'expect(sum(1, 2)).toBe(TOTAL)'

/** B1, B1b, B2, B5: a module the base holds that the lot modifies by adding `KINDS`, which the helper reads and throws on. */
export const KINDS_FILE = 'src/kinds.ts'
export const KINDS_BASE_TEXT = 'export const BASE_KIND = 1\n'
export const KINDS_LOT_TEXT = 'export const BASE_KIND = 1\nexport const KINDS = { total: 3 }\n'
export const HELPER_READING_KINDS_TEXT = [
	"import { KINDS } from '../src/kinds.ts'",
	'export function expectedTotal(): number {',
	'\treturn KINDS.total',
	'}',
	'',
].join('\n')
/** B1, B2: the case's call rewritten at phase 3 (another case hash than its red's). */
export const SUM_REWRITTEN_CALL = 'expect(sum(1, 2)).toBe(expectedTotal() + 0)'
/** B1b: the row added to the existing file at phase 3. */
export const ADDED_ROW_TITLE = 'adds again'
export const ADDED_ROW_ID = `src/sum.test.ts::sum > ${ADDED_ROW_TITLE}`

/** B7: waits when `multiply` is undefined (the base), past the case's own bound; passes at the head. */
export const WAITING_ON_MISSING_NAME_TEST_TEXT = [
	"import { multiply } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', { timeout: 50 }, async () => {",
	'\t\tif (multiply === undefined) await new Promise((resolve) => setTimeout(resolve, 2000))',
	'\t\texpect(multiply?.(2, 3)).toBe(6)',
	'\t})',
	'})',
	'',
].join('\n')

/** The head of the refusals the ran-green path prints when the base cannot judge a case. */
export const CANNOT_JUDGE_HEAD =
	'it ran green: this test proves nothing yet; the lot base cannot judge it: '
