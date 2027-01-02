/** The files of the lot of the rows on production changed outside any edit station (`tdd-drift-lot.ts`). */

export const DRIFT_BRANCH = 'feat/x'

export const ADD =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
export const REORDERED_ADD =
	'export function add(left: number, right: number): number {\n\treturn right + left\n}\n'
/** `add` as a formatter rewrites it. */
export const REFORMATTED_ADD =
	'export function add(left: number, right: number): number { return left + right }\n'

export const TEST_FILE = 'src/add.test.ts'
/** Red on `add`, whatever the order of its operands. */
export const FAILING_TEST = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('one plus two → four', () => { expect(add(1, 2)).toBe(4) })",
	'',
].join('\n')
