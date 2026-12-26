/**
 * The files of the rows of `tdd red` over cases reading a new name of a declined limits file: the base's `add` subtracts,
 * the lot's sums, so every case passes at the head and fails on the base. Each test file is a whole document.
 */
import { textOf } from './lot-symbol-evidence-fixtures.ts'

export const LIMITS_FILE = 'src/limits.constants.ts'
export const SAMPLE_FILE = 'src/sample.constants.ts'

export const LIMITS_BASE_TEXT = textOf('export const LIMIT = 1')
export const LIMITS_LOT_TEXT = textOf('export const LIMIT = 2', 'export const FRESH = 7')
export const SAMPLE_TEXT = textOf('export const LEFT = 1', 'export const RIGHT = 2')

/** A literal table whose second row reads the new name. */
export const TABLE_TEST_TEXT = textOf(
	"import { add } from './add.ts'",
	"import { FRESH } from './limits.constants.ts'",
	"import { LEFT, RIGHT } from './sample.constants.ts'",
	"import { expect, it } from 'vitest'",
	'function same(value: unknown): unknown {',
	'\treturn value',
	'}',
	'const ROWS = [',
	'\t{ actual: () => add(LEFT, RIGHT), expected: same(3) },',
	'\t{ actual: () => add(3, 4), expected: same(FRESH) },',
	'\t{ actual: () => add(RIGHT, LEFT), expected: same(3) },',
	']',
	"it.each(ROWS)('row %#', ({ actual, expected }) => {",
	'\texpect(actual()).toBe(expected)',
	'})',
)

/** The behaviour asserted against the new name. */
export const NAMING_TEST_TEXT = textOf(
	"import { add } from './add.ts'",
	"import { FRESH } from './limits.constants.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(add(3, 4)).toBe(FRESH)',
	'\t})',
	'})',
)

/** The same behaviour, the value written in the test in place of the name. */
export const WRITTEN_VALUE_TEST_TEXT = textOf(
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(add(3, 4)).toBe(7)',
	'\t})',
	'})',
)
