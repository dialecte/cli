/**
 * The files of the rows of `tdd red` over cases the base cannot run on what a lot adds to a declined limits file: the
 * base's `add` subtracts, the lot's sums and adds `multiply`, so every case passes at the head. Each test file is a whole
 * document.
 */
import { textOf } from './lot-symbol-evidence-fixtures.ts'
import {
	ADD_FILE,
	ADD_SUBTRACTING_TEXT,
	ADD_TEST_FILE,
} from './tdd-runners-node-workspace.constants.ts'

import type { CannotRunChange } from './tdd-red-declined-additions.types.ts'

export const LIMITS_FILE = 'src/limits.constants.ts'
export const SAMPLE_FILE = 'src/sample.constants.ts'
export const FRESH_HELPER_FILE = 'test/fresh.ts'

export const ADD_AND_MULTIPLY_TEXT = textOf(
	'export function add(left: number, right: number): number {',
	'\treturn left + right',
	'}',
	'export function multiply(left: number, right: number): number {',
	'\treturn left * right',
	'}',
)

export const LIMITS_BASE_TEXT = textOf('export const LIMIT = 1')
export const LIMITS_LOT_TEXT = textOf('export const LIMIT = 2', 'export const FRESH = 7')
export const SAMPLE_TEXT = textOf('export const LEFT = 1', 'export const RIGHT = 2')

/** A literal table whose second row calls the new export of a behaviour module with the new declined name. */
export const TABLE_TEST_TEXT = textOf(
	"import { add, multiply } from './add.ts'",
	"import { FRESH } from './limits.constants.ts'",
	"import { LEFT, RIGHT } from './sample.constants.ts'",
	"import { expect, it } from 'vitest'",
	'const ROWS = [',
	'\t{ actual: () => add(LEFT, RIGHT), expected: () => 3 },',
	'\t{ actual: () => multiply(FRESH, 1), expected: () => FRESH },',
	'\t{ actual: () => add(RIGHT, LEFT), expected: () => 3 },',
	']',
	"it.each(ROWS)('row %#', ({ actual, expected }) => {",
	'\texpect(actual()).toBe(expected())',
	'})',
)

export const REMOVING_BASE_TEXT = textOf('export const LIMIT = 1', 'export const OLD = 2')
export const REMOVING_LOT_TEXT = textOf('export const LIMIT = 1', 'export const FRESH = 7')
export const FRESH_HELPER_TEXT = textOf(
	"import { FRESH } from '../src/limits.constants.ts'",
	'export function fresh(): number {',
	"\tif (FRESH === undefined) throw new Error('FRESH missing on the base')",
	'\treturn FRESH',
	'}',
)

/** A test file of the one case `add > one`, its `assertion`, after `head`. */
function oneCase(params: { head: string[]; assertion: string }): string {
	const { head, assertion } = params
	return textOf(
		...head,
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		"\tit('one', () => {",
		`\t\t${assertion}`,
		'\t})',
		'})',
	)
}

export const HELPED_TEST_TEXT = oneCase({
	head: ["import { add } from './add.ts'", "import { fresh } from '../test/fresh.ts'"],
	assertion: 'expect(add(3, 4)).toBe(fresh())',
})

export const RULES_BASE_TEXT = textOf(
	'export const LIMIT = 1',
	'export const RULES = { first: () => 1 }',
)
export const RULES_LOT_TEXT = textOf(
	'export const LIMIT = 2',
	'export const RULES = { first: () => 1, next: () => 7 }',
)
export const MODULE_SCOPE_KEY_TEST_TEXT = oneCase({
	head: ["import { RULES } from './limits.constants.ts'", 'const wanted = RULES.next()'],
	assertion: 'expect(wanted).toBe(7)',
})

export const MESSAGES_BASE_TEXT = textOf(
	'export const LIMIT = 1',
	"export const MESSAGES = { old: 'old {n}' }",
)
export const MESSAGES_LOT_TEXT = textOf(
	'export const LIMIT = 2',
	"export const MESSAGES = { old: 'old {n}', over: 'over {n}' }",
)
export const BUILT_MESSAGE_TEST_TEXT = oneCase({
	head: ["import { add } from './add.ts'", "import { MESSAGES } from './limits.constants.ts'"],
	assertion: "expect(`over ${add(3, 4)}`).toBe(MESSAGES.over.replace('{n}', '7'))",
})

/** A case reading the new declined name and passing on the base all the same. */
export const PASSING_TEST_TEXT = oneCase({
	head: ["import { FRESH } from './limits.constants.ts'"],
	assertion: 'expect(Number(FRESH ?? 7)).toBe(7)',
})

/** The base commit holding the wrong `add` and the limits file `limits`; the lot's tree: the fixed `add`, `written`. */
function changeOf(params: {
	limits: string
	written: Record<string, string>
	evidence: CannotRunChange['evidence']
}): CannotRunChange {
	const { limits, written, evidence } = params
	return {
		committed: { [ADD_FILE]: ADD_SUBTRACTING_TEXT, [LIMITS_FILE]: limits },
		written: { [ADD_FILE]: ADD_AND_MULTIPLY_TEXT, ...written },
		evidence,
	}
}

/** The changes whose one case `add > one` the base cannot run, by row title. */
export const CANNOT_RUN_CHANGES: Record<string, CannotRunChange> = {
	'a helper throwing on a new export of a file that also removes one, an exact entry → revised, the line names the helper':
		changeOf({
			limits: REMOVING_BASE_TEXT,
			written: {
				[LIMITS_FILE]: REMOVING_LOT_TEXT,
				[FRESH_HELPER_FILE]: FRESH_HELPER_TEXT,
				[ADD_TEST_FILE]: HELPED_TEST_TEXT,
			},
			evidence: [{ file: FRESH_HELPER_FILE, names: 'FRESH', target: LIMITS_FILE }],
		}),
	'a load failure on a new key of a declined file, an exact entry → revised, the line names the key':
		changeOf({
			limits: RULES_BASE_TEXT,
			written: {
				[LIMITS_FILE]: RULES_LOT_TEXT,
				[ADD_TEST_FILE]: MODULE_SCOPE_KEY_TEST_TEXT,
			},
			evidence: [{ file: ADD_TEST_FILE, names: 'RULES.next', target: LIMITS_FILE }],
		}),
	'a message built from a new key of a declined file, an exact entry → revised, the line names the key':
		changeOf({
			limits: MESSAGES_BASE_TEXT,
			written: {
				[LIMITS_FILE]: MESSAGES_LOT_TEXT,
				[ADD_TEST_FILE]: BUILT_MESSAGE_TEST_TEXT,
			},
			evidence: [{ file: ADD_TEST_FILE, names: 'MESSAGES.over', target: LIMITS_FILE }],
		}),
}
