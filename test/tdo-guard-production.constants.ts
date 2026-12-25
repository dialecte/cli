import { HELPER_SCENARIO_TIMEOUT } from './test-timing.constants.ts'

/** Up to six `tdd` runs, each a vitest start, plus the guard's second runner call: twice the helper bound. */
export const TDO_GUARD_SCENARIO_TIMEOUT = 2 * HELPER_SCENARIO_TIMEOUT

/** The scenarios of a real lot worktree (a station run and a revisions store line added): three times the helper bound. */
export const TDO_GUARD_LOT_SCENARIO_TIMEOUT = 3 * HELPER_SCENARIO_TIMEOUT

export const TDO_NOW = new Date('2026-12-25T12:00:00.000Z')

export const TDO_ADD_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"

export const TDO_ADD_IMPLEMENTED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** An unrelated production file: it moves production without touching `add`. */
export const TDO_EXTRA_PRODUCTION = 'export const EXTRA = 1\n'

/** The one line of the TDO test file that changes between the proof and the red. */
export const TDO_EXPECTED_PROVEN = 'const EXPECTED = [[1, 2, 3]]'
export const TDO_EXPECTED_GROWN = 'const EXPECTED = [[1, 2, 3], [2, 2, 5]]'

/**
 * The TDO fixture's test file: data above the describe, the case's call reading it. The sum is the third element of a
 * row.
 */
export const TDO_ADD_TEST = [
	"import { add } from './add.ts'",
	'',
	"import { describe, expect, it } from 'vitest'",
	'',
	TDO_EXPECTED_PROVEN,
	'',
	"describe('add', () => {",
	"\tit('sums each row', () => {",
	'\t\texpect(EXPECTED.map(([left, right]) => add(left, right))).toEqual(EXPECTED.map(([, , sum]) => sum))',
	'\t})',
	'})',
	'',
].join('\n')

export const TDO_ADD_TEST_GROWN = TDO_ADD_TEST.replace(TDO_EXPECTED_PROVEN, TDO_EXPECTED_GROWN)

export const TDO_CASE = { file: 'src/add.test.ts', name: 'add > sums each row' }

/** A new test file whose case fails on `add` as implemented. */
export const TDO_MORE_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add more', () => {",
	"\tit('two plus two → five', () => { expect(add(2, 2)).toBe(5) })",
	'})',
	'',
].join('\n')

export const TDO_MORE_CASE = {
	file: 'src/add-more.test.ts',
	name: 'add more > two plus two → five',
}

export const TDO_REVISED_REASON = 'the table grew'

export const TDO_FLAG_RED_AFTER_GREEN = 'red after green'

/** The production the ledger rows of the unit cases are taken at, and another one. */
export const TDO_PRODUCTION_P = 'p'.repeat(64)
export const TDO_PRODUCTION_Q = 'q'.repeat(64)
