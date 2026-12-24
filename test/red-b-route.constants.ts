/**
 * The lots of design RDB-1a step 3's route rows (3.11-3.14): a sibling's edit that outdated a case's red, and the way
 * back through `lot revised`: the case that went green at head, the production that passes only one of two cases,
 * and the lot-added module the base cannot load.
 */
import { SUM_TEST_FILE } from './red-b-lot.constants.ts'

import type { RedBFile } from './red-b-lot.types.ts'

/** The reason the lane gives for the route's entry. */
export const SIBLING_EDIT_REASON = "a sibling's edit moved the file"

export const EDITED_TITLE = 'adds two numbers'
export const ZERO_TITLE = 'adds zero'
export const ZERO_ID = `${SUM_TEST_FILE}::sum > ${ZERO_TITLE}`

/** `sum` once it passes the zero case only (the implementer's first step). */
export const SUM_ZERO_ONLY =
	'export function sum(a: number, b: number): number {\n\treturn a === 0 ? a + b : a - b\n}\n'

/** The route's file before and after the sibling's edit of the case `adds two numbers` (the zero case reads `sum(0, 2)`). */
export const ZERO_FILE_BEFORE: RedBFile = {
	file: SUM_TEST_FILE,
	cases: [{ title: EDITED_TITLE }, { title: ZERO_TITLE, expectation: 'expect(sum(0, 2)).toBe(2)' }],
}
export const ZERO_FILE_AFTER: RedBFile = {
	file: SUM_TEST_FILE,
	cases: [
		{ title: EDITED_TITLE, expectation: 'expect(sum(1, 2)).toBe(expectedTotal() - 1)' },
		{ title: ZERO_TITLE, expectation: 'expect(sum(0, 2)).toBe(2)' },
	],
}

/** What the zero case reads on the base (`sum(0, 2)` is `-2` there). */
export const ZERO_ON_BASE = 'assertion: expected -2 to be 2 // Object.is equality'

/** Row 3.12's zero case passes on the base too once the sibling's edit moves a constant of the file it reads. */
export const KIND_BEFORE = "const KIND = 'string'"
export const KIND_AFTER = "const KIND = 'number'"
export const KIND_ZERO_EXPECTATION = 'expect(typeof sum(0, 2)).toBe(KIND)'
export const KIND_FILE_BEFORE: RedBFile = {
	file: SUM_TEST_FILE,
	imports: [KIND_BEFORE],
	cases: [{ title: EDITED_TITLE }, { title: ZERO_TITLE, expectation: KIND_ZERO_EXPECTATION }],
}
export const KIND_FILE_AFTER: RedBFile = {
	file: SUM_TEST_FILE,
	imports: [KIND_AFTER],
	cases: [
		{ title: EDITED_TITLE, expectation: 'expect(sum(1, 2)).toBe(expectedTotal() - 1)' },
		{ title: ZERO_TITLE, expectation: KIND_ZERO_EXPECTATION },
	],
}

/** The lot-0718 shape: a module and its test the lot adds, so the base cannot load the test file. */
export const CASE_ID_MODULE = 'src/case-id.ts'
export const CASE_ID_TEST = 'src/case-id.test.ts'
export const CASE_ID_STUB =
	"export function caseId(name: string): string {\n\tthrow new Error('not implemented: caseId')\n}\n"
export const CASE_ID_ONLY_A =
	"export function caseId(name: string): string {\n\tif (name === 'a') return name\n\tthrow new Error('not implemented: caseId')\n}\n"
export const CASE_ID_DONE = 'export function caseId(name: string): string {\n\treturn name\n}\n'
export const MAPS_TITLE = 'maps unknown'
export const KEEPS_TITLE = 'keeps a'
export const KEEPS_ID = `${CASE_ID_TEST}::sum > ${KEEPS_TITLE}`
export const MAPS_ID = `${CASE_ID_TEST}::sum > ${MAPS_TITLE}`
export const CASE_ID_KEEPS = "expect(caseId('a')).toBe('a')"
export const CASE_ID_FILE_BEFORE: RedBFile = {
	file: CASE_ID_TEST,
	imports: ["import { caseId } from './case-id.ts'"],
	cases: [
		{ title: MAPS_TITLE, expectation: "expect(caseId('x')).toBe('x!')" },
		{ title: KEEPS_TITLE, expectation: CASE_ID_KEEPS },
	],
}
export const CASE_ID_FILE_AFTER: RedBFile = {
	...CASE_ID_FILE_BEFORE,
	cases: [
		{ title: MAPS_TITLE, expectation: "expect(caseId('x')).toBe('x')" },
		{ title: KEEPS_TITLE, expectation: CASE_ID_KEEPS },
	],
}

/** The refusal's prefix of a base that cannot load the file: the failure's kind and `(not a red)`. */
export const NOT_A_RED_PREFIX = '[a-z-]+ \\(not a red\\): '
