/**
 * The files of the scratch packages of the base-run rows on what a lot adds to a behaviour module or to a declined
 * constants file: whole documents. The vitest config and the test file's path are the base package's.
 */

import {
	ADD_FILE,
	ADD_KEPT_AND_MULTIPLY_TEXT,
	ADD_TEST_FILE,
	LIMITS_FILE,
} from './base-red-lot-symbol.constants.ts'
import { textOf } from './lot-symbol-evidence-fixtures.ts'

import { expect } from 'vitest'

import type { DeclinedAdditionRow } from './base-red-declined-additions.types.ts'

/** A behaviour module exporting an object, which the lot gives one more key. */
export const OPERATIONS_FILE = 'src/operations.ts'
export const OPERATIONS_BASE_TEXT = [
	'export const OPERATIONS = {',
	'\tadd: (left: number, right: number): number => left - right,',
	'}',
	'',
].join('\n')
export const OPERATIONS_LOT_TEXT = [
	'export const OPERATIONS = {',
	'\tadd: (left: number, right: number): number => left + right,',
	'\tmultiply: (left: number, right: number): number => left * right,',
	'}',
	'',
].join('\n')

/** The case calls the added key, which throws on the base. */
export const ADDED_KEY_CALL_TEST_TEXT = [
	"import { OPERATIONS } from './operations.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one', () => {",
	'\t\texpect(OPERATIONS.multiply(2, 3)).toBe(6)',
	'\t})',
	'})',
	'',
].join('\n')

const VITEST = "import { describe, expect, it } from 'vitest'"
const ADD_IMPORT = "import { add } from './add.ts'"
const LIMITS_HELPER_FILE = 'test/fresh.ts'

/** A test file of the one case `add > one`, its body `lines`, after the imports and module-scope lines `head`. */
function oneCase(head: string[], ...lines: string[]): string {
	return textOf(
		...head,
		VITEST,
		"describe('add', () => {",
		"\tit('one', () => {",
		...lines,
		'\t})',
		'})',
	)
}

/** The one evidence entry of the test file on the declined limits file. */
function limitsEvidence(params: { names?: string[]; keys?: string[] }) {
	const { names = [], keys } = params
	return {
		file: ADD_TEST_FILE,
		target: LIMITS_FILE,
		names,
		...(keys && { keys }),
		entirelyNew: false,
	}
}

/** A refusal that ends at the failure's line. */
const AT_THE_KIND_LINE = expect.stringMatching(/^[a-z-]+ \(not a red\): [^;]+$/)

export const DECLINED_ADDITION_ROWS: Record<string, DeclinedAdditionRow> = {
	'a case throwing on a new key of a declined file → cannot judge, with the key': {
		committed: {
			[LIMITS_FILE]: textOf('export const LIMIT = 1', 'export const LIMITS = { max: 1 }'),
		},
		written: {
			[LIMITS_FILE]: textOf(
				'export const LIMIT = 2',
				'export const LIMITS = { max: 1, step: { size: 2 } }',
			),
			[ADD_TEST_FILE]: oneCase(
				["import { LIMITS } from './limits.constants.ts'"],
				'\t\texpect(LIMITS.step.size).toBe(2)',
			),
		},
		expected: {
			kind: 'refused',
			cannotJudge: true,
			evidence: [limitsEvidence({ keys: ['LIMITS.step'] })],
		},
	},
	'a load failure calling a method of a new key of a declined file → cannot judge, with the key': {
		committed: {
			[LIMITS_FILE]: textOf('export const LIMIT = 1', 'export const RULES = { first: () => 1 }'),
		},
		written: {
			[LIMITS_FILE]: textOf(
				'export const LIMIT = 2',
				'export const RULES = { first: () => 1, next: () => 7 }',
			),
			[ADD_TEST_FILE]: oneCase(
				["import { RULES } from './limits.constants.ts'", 'const wanted = RULES.next()'],
				'\t\texpect(wanted).toBe(7)',
			),
		},
		expected: {
			kind: 'refused',
			cannotJudge: true,
			evidence: [limitsEvidence({ keys: ['RULES.next'] })],
		},
	},
	'a missing export of a behaviour module beside a read of a new declined name → cannot judge, both targets':
		{
			committed: { [LIMITS_FILE]: textOf('export const LIMIT = 1') },
			written: {
				[LIMITS_FILE]: textOf('export const LIMIT = 2', 'export const FRESH = 7'),
				[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
				[ADD_TEST_FILE]: oneCase(
					["import { multiply } from './add.ts'", "import { FRESH } from './limits.constants.ts'"],
					'\t\texpect(multiply(FRESH, 1)).toBe(FRESH)',
				),
			},
			expected: {
				kind: 'refused',
				cannotJudge: true,
				evidence: [
					{ file: ADD_TEST_FILE, target: ADD_FILE, names: ['multiply'], entirelyNew: false },
					limitsEvidence({ names: ['FRESH'] }),
				],
			},
		},
	'a file removing one export and adding another, read by a helper that throws → cannot judge, the helper':
		{
			committed: { [LIMITS_FILE]: textOf('export const LIMIT = 1', 'export const OLD = 2') },
			written: {
				[LIMITS_FILE]: textOf('export const LIMIT = 1', 'export const FRESH = 7'),
				[LIMITS_HELPER_FILE]: textOf(
					"import { FRESH } from '../src/limits.constants.ts'",
					'export function fresh(): number {',
					"\tif (FRESH === undefined) throw new Error('FRESH missing on the base')",
					'\treturn FRESH',
					'}',
				),
				[ADD_TEST_FILE]: oneCase(
					[ADD_IMPORT, "import { fresh } from '../test/fresh.ts'"],
					'\t\texpect(add(3, 4)).toBe(fresh())',
				),
			},
			dependencies: [LIMITS_HELPER_FILE],
			expected: {
				kind: 'refused',
				cannotJudge: true,
				evidence: [
					{ file: LIMITS_HELPER_FILE, target: LIMITS_FILE, names: ['FRESH'], entirelyNew: false },
				],
			},
		},
	'a case reading only a changed name, throwing its own type error → refused, judged': {
		committed: { [LIMITS_FILE]: textOf('export const LIMIT = 1') },
		written: {
			[LIMITS_FILE]: textOf('export const LIMIT = 2'),
			[ADD_TEST_FILE]: oneCase(
				["import { LIMIT } from './limits.constants.ts'"],
				"\t\tconst missing = JSON.parse('null')",
				'\t\texpect(missing.value).toBe(LIMIT)',
			),
		},
		expected: { kind: 'refused', reason: AT_THE_KIND_LINE },
		judged: true,
	},
	'a timeout in a case reading a new declined name → the refusal ends at the failure line': {
		committed: { [LIMITS_FILE]: textOf('export const LIMIT = 1') },
		written: {
			[LIMITS_FILE]: textOf('export const LIMIT = 2', 'export const FRESH = 7'),
			[ADD_TEST_FILE]: textOf(
				"import { FRESH } from './limits.constants.ts'",
				VITEST,
				"describe('add', () => {",
				"\tit('one', { timeout: 50 }, async () => {",
				'\t\tif (FRESH === undefined) await new Promise((resolve) => setTimeout(resolve, 2000))',
				'\t\texpect(FRESH).toBe(7)',
				'\t})',
				'})',
			),
		},
		expected: { kind: 'refused', reason: AT_THE_KIND_LINE },
		judged: true,
	},
}
