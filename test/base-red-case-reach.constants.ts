/**
 * The files of the scratch packages of the base-run rows on what one case reaches: the base commit holds `add`, a state
 * module and a limits file; the lot changes one limit (so the limits file is declined) and adds `FRESH` to it. Each test
 * file is a whole document.
 */
import { UNDEFINED_READ_PIN } from './declined-red.constants.ts'
import { declinedRedReasonOf } from './declined-red.ts'
import { textOf } from './lot-symbol-evidence-fixtures.ts'

import { expect } from 'vitest'

import type { ReachOutcome, ReachRow } from './base-red-case-reach.types.ts'

export const REACH_TEST_FILE = 'src/add.test.ts'
const ADD_FILE = 'src/add.ts'
const LIMITS_FILE = 'src/limits.constants.ts'
const WIDTHS_FILE = 'src/widths.constants.ts'
const HELPER_FILE = 'test/fresh.ts'
const PRODUCT_FILE = 'test/product.ts'

/** The files the base commit holds beside the config and the wrong `add`. */
export const REACH_BASE_FILES: Record<string, string> = {
	[LIMITS_FILE]: textOf('export const LIMIT = 1', 'export const LIMITS = { max: 1 }'),
	[WIDTHS_FILE]: textOf('export const WIDTH = 1'),
	'src/state.ts': textOf(
		'let held: unknown',
		'export function start(value: unknown): unknown {',
		'\theld = value',
		'\treturn value',
		'}',
		'export function started(): unknown {',
		'\treturn held',
		'}',
	),
}

/** The files the lot's tree holds in every row. */
export const REACH_LOT_FILES: Record<string, string> = {
	[LIMITS_FILE]: textOf(
		'export const LIMIT = 2',
		'export const LIMITS = { max: 1, next: 2 }',
		'export const FRESH = 7',
	),
}

const ADD_IMPORT = "import { add } from './add.ts'"
const FRESH_IMPORT = "import { FRESH } from './limits.constants.ts'"
const STATE_IMPORT = "import { start, started } from './state.ts'"
const VITEST = "import { beforeEach, describe, expect, it, vi } from 'vitest'"

/** The case that reads only what the base holds and fails there on a defined value. */
const NEIGHBOUR_LINES = ["it('neighbour', () => {", '\texpect(add(1, 2)).toBe(3)', '})']
/** The case that reads the new name in its own code. */
const DIRECT_LINES = ["it('direct', () => {", '\texpect(add(3, 4)).toBe(FRESH)', '})']

const RED: ReachOutcome = { kind: 'red' }
const NAMED: ReachOutcome = {
	kind: 'refused',
	reason: declinedRedReasonOf(`FRESH of ${LIMITS_FILE}`),
}
const REFUSED: ReachOutcome = {
	kind: 'refused',
	reason: expect.stringContaining(UNDEFINED_READ_PIN),
}

export const NEIGHBOUR_ROWS: Record<string, ReachRow> = {
	'one case asserting on a new declined name, one failing on a defined value → the first refused naming the read, the second red':
		{
			test: textOf(ADD_IMPORT, FRESH_IMPORT, VITEST, ...DIRECT_LINES, ...NEIGHBOUR_LINES),
			cases: { direct: NAMED, neighbour: RED },
		},
	'one case asserting on new names of two declined files → refused naming both reads, the neighbour red':
		{
			test: textOf(
				ADD_IMPORT,
				FRESH_IMPORT,
				"import { WIDEST } from './widths.constants.ts'",
				VITEST,
				"it('both', () => {",
				'\texpect([add(3, 4), add(4, 5)]).toEqual([FRESH, WIDEST])',
				'})',
				...NEIGHBOUR_LINES,
			),
			written: {
				[WIDTHS_FILE]: textOf('export const WIDTH = 2', 'export const WIDEST = 9'),
			},
			cases: {
				both: {
					kind: 'refused',
					reason: declinedRedReasonOf(`FRESH of ${LIMITS_FILE}; WIDEST of ${WIDTHS_FILE}`),
				},
				neighbour: RED,
			},
		},
}

export const TABLE_ROWS: Record<string, ReachRow> = {
	'a literal table with one row reading the new name → that row refused, every other row red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			"import { LEFT, RIGHT } from './sample.constants.ts'",
			VITEST,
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
		),
		written: {
			'src/sample.constants.ts': textOf('export const LEFT = 1', 'export const RIGHT = 2'),
		},
		cases: { 'row 0': RED, 'row 1': NAMED, 'row 2': RED },
	},
}

export const DEPENDED_ROWS: Record<string, ReachRow> = {
	'the name reached through a local function → refused, the neighbour red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			"describe('scoped', () => {",
			'\tconst wanted = FRESH',
			'\tfunction fresh() {',
			'\t\treturn wanted',
			'\t}',
			"\tit('reads', () => {",
			'\t\texpect(add(3, 4)).toBe(fresh())',
			'\t})',
			'})',
			...NEIGHBOUR_LINES,
		),
		cases: { 'scoped > reads': NAMED, neighbour: RED },
	},
	'the name reached through a module constant → refused, the neighbour red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			'const wanted = FRESH',
			"it('reads', () => {",
			'\texpect(add(3, 4)).toBe(wanted)',
			'})',
			...NEIGHBOUR_LINES,
		),
		cases: { reads: NAMED, neighbour: RED },
	},
	'the name reached through a `beforeEach` of the suite → refused, the neighbour red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			STATE_IMPORT,
			VITEST,
			"describe('hooked', () => {",
			'\tbeforeEach(() => {',
			'\t\tstart(FRESH)',
			'\t})',
			"\tit('reads', () => {",
			'\t\texpect(started()).toBe(7)',
			'\t})',
			'})',
			...NEIGHBOUR_LINES,
		),
		cases: { 'hooked > reads': NAMED, neighbour: RED },
	},
	'the name reached through the table of a `describe.each` → refused, the neighbour red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			"describe.each([{ wanted: FRESH }])('each', ({ wanted }) => {",
			"\tit('reads', () => {",
			'\t\texpect(add(3, 4)).toBe(wanted)',
			'\t})',
			'})',
			...NEIGHBOUR_LINES,
		),
		cases: { 'each > reads': NAMED, neighbour: RED },
	},
	'the name reached through an assignment in another case → refused, the neighbour red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			'let held: unknown = 0',
			"it('sets', () => {",
			'\theld = FRESH',
			'\texpect(held).toBe(7)',
			'})',
			"it('reads', () => {",
			'\texpect(add(3, 4)).toBe(held)',
			'})',
			...NEIGHBOUR_LINES,
		),
		cases: { sets: NAMED, reads: NAMED, neighbour: RED },
	},
}

export const LOAD_ROWS: Record<string, ReachRow> = {
	'a module constant running a call with the new name, not named by the case → refused': {
		test: textOf(
			FRESH_IMPORT,
			VITEST,
			"const spy = vi.spyOn(Math, 'abs').mockReturnValue(FRESH)",
			"it('reads', () => {",
			'\texpect(Math.abs(-3)).toBe(7)',
			'})',
		),
		cases: { reads: REFUSED },
	},
	'a constant of the suite running a call with the new name → refused': {
		test: textOf(
			FRESH_IMPORT,
			STATE_IMPORT,
			VITEST,
			"describe('suite', () => {",
			'\tconst stop = start(FRESH)',
			"\tit('reads', () => {",
			'\t\texpect(started()).toBe(7)',
			'\t})',
			'})',
		),
		cases: { 'suite > reads': REFUSED },
	},
	'a call with the new name in the body of a sibling suite → refused': {
		test: textOf(
			FRESH_IMPORT,
			STATE_IMPORT,
			VITEST,
			"describe('sibling', () => {",
			'\tstart(FRESH)',
			"\tit('other', () => {})",
			'})',
			"it('reads', () => {",
			'\texpect(started()).toBe(7)',
			'})',
		),
		cases: { reads: REFUSED },
	},
	'a member assigned the new name in another case, its object named by the case → refused': {
		test: textOf(
			FRESH_IMPORT,
			VITEST,
			'const held: { value: unknown } = { value: 0 }',
			"it('sets', () => {",
			'\theld.value = FRESH',
			'})',
			"it('reads', () => {",
			'\texpect(held.value).toBe(7)',
			'})',
		),
		cases: { sets: { kind: 'passes' }, reads: REFUSED },
	},
}

export const UNTOLD_ROWS: Record<string, ReachRow> = {
	'a case registered in a loop → refused as its file': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			'for (const wanted of [3]) {',
			"\tit('looped', () => {",
			'\t\texpect(add(1, 2)).toBe(wanted)',
			'\t})',
			'}',
			...DIRECT_LINES,
		),
		cases: { looped: REFUSED },
	},
	'a row of a computed table → refused as its table': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			'const ROWS = [{ wanted: 3 }, { wanted: FRESH }].filter(Boolean)',
			"it.each(ROWS)('row %#', ({ wanted }) => {",
			'\texpect(add(1, 2)).toBe(wanted)',
			'})',
		),
		cases: { 'row 0': REFUSED },
	},
	'a row of a table holding a spread → refused as its table': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			'const MORE = [{ wanted: FRESH }]',
			'const ROWS = [{ wanted: 3 }, ...MORE]',
			"it.each(ROWS)('row %#', ({ wanted }) => {",
			'\texpect(add(1, 2)).toBe(wanted)',
			'})',
		),
		cases: { 'row 0': REFUSED },
	},
	'two rows of one name → refused as their table': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			"it.each([{ wanted: 3 }, { wanted: FRESH }])('row', ({ wanted }) => {",
			'\texpect(add(1, 2)).toBe(wanted)',
			'})',
		),
		cases: { row: REFUSED },
	},
}

export const NOT_REACHED_ROWS: Record<string, ReachRow> = {
	'the name only in a type position of the case → red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			"it('typed', () => {",
			'\tconst wanted: typeof FRESH | number = 3',
			'\texpect(add(1, 2)).toBe(wanted)',
			'})',
			...DIRECT_LINES,
		),
		cases: { typed: RED, direct: NAMED },
	},
	'the name only as a property name of the case → red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			"it('keyed', () => {",
			'\tconst record = { FRESH: 3 }',
			'\texpect(add(1, 2)).toBe(record.FRESH)',
			'})',
			...DIRECT_LINES,
		),
		cases: { keyed: RED, direct: NAMED },
	},
	'the name only in an inert constant the case does not name → red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			'const later = { value: FRESH }',
			...NEIGHBOUR_LINES,
		),
		cases: { neighbour: RED },
	},
	'the name only in a hook of a sibling suite → red': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			STATE_IMPORT,
			VITEST,
			"describe('sibling', () => {",
			'\tbeforeEach(() => {',
			'\t\tstart(FRESH)',
			'\t})',
			"\tit('other', () => {})",
			'})',
			...NEIGHBOUR_LINES,
		),
		cases: { neighbour: RED },
	},
}

export const UNCHANGED_ROWS: Record<string, ReachRow> = {
	'an assertion on a new key of a declined file → red': {
		test: textOf(
			"import { LIMITS } from './limits.constants.ts'",
			VITEST,
			"it('keyed', () => {",
			'\texpect(LIMITS.next).toBe(2)',
			'})',
		),
		cases: { keyed: RED },
	},
	'an assertion on a new declined name read through a helper → red': {
		test: textOf(
			ADD_IMPORT,
			"import { fresh } from '../test/fresh.ts'",
			VITEST,
			"it('helped', () => {",
			'\texpect(add(3, 4)).toBe(fresh())',
			'})',
		),
		written: {
			[HELPER_FILE]: textOf(
				"import { FRESH } from '../src/limits.constants.ts'",
				'export const fresh = () => FRESH',
			),
		},
		dependencies: [HELPER_FILE],
		cases: { helped: RED },
	},
}

/** `add` as the lot ends with it, `multiply` added. */
const ADD_AND_MULTIPLY_TEXT = textOf(
	'export function add(left: number, right: number): number {',
	'\treturn left - right',
	'}',
	'export function multiply(left: number, right: number): number {',
	'\treturn left * right',
	'}',
)

/** The case that throws a type error of its own, on values the base gives. */
const OWN_ERROR_LINES = [
	"it('own error', () => {",
	"\tconst missing = JSON.parse('null')",
	'\texpect(missing.value).toBe(add(1, 2))',
	'})',
]

/** The lot's `multiply`, and the helper that calls it. */
const PRODUCT_WRITTEN: Record<string, string> = {
	[ADD_FILE]: ADD_AND_MULTIPLY_TEXT,
	[PRODUCT_FILE]: textOf(
		"import { multiply } from '../src/add.ts'",
		'export function product(): number {',
		'\treturn multiply(2, 3)',
		'}',
	),
}

/** The case that reaches the new export through the helper: the base cannot run it. */
const HELPED_CANNOT_JUDGE: ReachOutcome = {
	kind: 'refused',
	reason: expect.any(String),
	cannotJudge: true,
	evidence: [{ file: PRODUCT_FILE, target: ADD_FILE, names: ['multiply'], entirelyNew: false }],
}

export const NON_RED_ROWS: Record<string, ReachRow> = {
	'a case throwing its own type error beside one reading a new export of a behaviour module → the first refused alone, the second cannot judge':
		{
			test: textOf(
				"import { add, multiply } from './add.ts'",
				VITEST,
				...OWN_ERROR_LINES,
				"it('uses', () => {",
				'\texpect(multiply(2, 3)).toBe(6)',
				'})',
			),
			written: { [ADD_FILE]: ADD_AND_MULTIPLY_TEXT },
			cases: {
				'own error': { kind: 'refused', reason: expect.stringContaining('(not a red)') },
				uses: {
					kind: 'refused',
					reason: expect.any(String),
					cannotJudge: true,
					evidence: [
						{ file: REACH_TEST_FILE, target: ADD_FILE, names: ['multiply'], entirelyNew: false },
					],
				},
			},
		},
	'a case reading a new export of a behaviour module through a helper it calls → cannot judge, the helper':
		{
			test: textOf(
				"import { product } from '../test/product.ts'",
				VITEST,
				"it('helped', () => {",
				'\texpect(product()).toBe(6)',
				'})',
			),
			written: PRODUCT_WRITTEN,
			dependencies: [PRODUCT_FILE],
			cases: { helped: HELPED_CANNOT_JUDGE },
		},
	'a case throwing its own type error beside one reading a new export through a helper → the first refused alone, the second cannot judge':
		{
			test: textOf(
				"import { add } from './add.ts'",
				"import { product } from '../test/product.ts'",
				VITEST,
				...OWN_ERROR_LINES,
				"it('helped', () => {",
				'\texpect(product()).toBe(6)',
				'})',
			),
			written: PRODUCT_WRITTEN,
			dependencies: [PRODUCT_FILE],
			cases: {
				'own error': { kind: 'refused', reason: expect.stringContaining('(not a red)') },
				helped: HELPED_CANNOT_JUDGE,
			},
		},
}

const EXTENDED_IMPORT = "import { describe, expect, it, test as base } from 'vitest'"
const TEST_IMPORT = "import { describe, expect, it, test } from 'vitest'"

/** A test file whose suite `overridden` sets the fixture `wanted` by `setting`, its case asserting it. */
function fixtureSet(setting: string): string {
	return textOf(
		ADD_IMPORT,
		FRESH_IMPORT,
		EXTENDED_IMPORT,
		'const test = base.extend({ wanted: 3 as unknown })',
		"describe('overridden', () => {",
		`\t${setting}`,
		"\ttest('reads', ({ wanted }) => {",
		'\t\texpect(add(3, 4)).toBe(wanted)',
		'\t})',
		'})',
		...NEIGHBOUR_LINES,
	)
}

/** A test file whose suite `around` runs under `hook`, which starts the state with the new name. */
function runAround(hook: string): string {
	return textOf(
		ADD_IMPORT,
		FRESH_IMPORT,
		STATE_IMPORT,
		TEST_IMPORT,
		"describe('around', () => {",
		`\t${hook}(async (run) => {`,
		'\t\tstart(FRESH)',
		'\t\tawait run()',
		'\t})',
		"\tit('reads', () => {",
		'\t\texpect(started()).toBe(7)',
		'\t})',
		'})',
		...NEIGHBOUR_LINES,
	)
}

/** A test file whose sibling suite, declared by `suite`, starts the state with the new name as the file loads. */
function startedBySuite(suite: string): string {
	return textOf(
		FRESH_IMPORT,
		STATE_IMPORT,
		"import { WIDEST } from './widths.constants.ts'",
		TEST_IMPORT,
		`${suite}('sibling', () => {`,
		'\tstart(FRESH)',
		"\tit('other', () => {",
		'\t\texpect(WIDEST).toBe(9)',
		'\t})',
		'})',
		"it('reads', () => {",
		'\texpect(started()).toBe(7)',
		'})',
	)
}

/** The row of a sibling suite declared by `suite`, its other case reading a new name the reading case does not. */
function startedRow(suite: string): ReachRow {
	return {
		test: startedBySuite(suite),
		written: {
			[WIDTHS_FILE]: textOf('export const WIDTH = 2', 'export const WIDEST = 9'),
		},
		cases: { reads: NAMED },
	}
}

const OVERRIDDEN_CASES = { 'overridden > reads': NAMED, neighbour: RED }
const AROUND_CASES = { 'around > reads': NAMED, neighbour: RED }

export const LATE_READ_ROWS: Record<string, ReachRow> = {
	'a fixture overridden with the new name in the suite of the case → refused, the neighbour red': {
		test: fixtureSet('test.override({ wanted: FRESH })'),
		cases: OVERRIDDEN_CASES,
	},
	'a fixture overridden by a function returning the new name → refused, the neighbour red': {
		test: fixtureSet("test.override('wanted', () => FRESH)"),
		cases: OVERRIDDEN_CASES,
	},
	'a fixture scoped to the new name in the suite of the case → refused, the neighbour red': {
		test: fixtureSet('test.scoped({ wanted: FRESH })'),
		cases: OVERRIDDEN_CASES,
	},
	'a `test.aroundEach` of the suite running with the new name → refused, the neighbour red': {
		test: runAround('test.aroundEach'),
		cases: AROUND_CASES,
	},
	'a `test.aroundAll` of the suite running with the new name → refused, the neighbour red': {
		test: runAround('test.aroundAll'),
		cases: AROUND_CASES,
	},
	'a `test.describe` sibling suite running with the new name at load → refused':
		startedRow('test.describe'),
	'a `test.suite` sibling suite running with the new name at load → refused':
		startedRow('test.suite'),
	'a `test.describe.each` sibling suite running with the new name at load → refused':
		startedRow('test.describe.each([1])'),
	'a `test.describe.concurrent` sibling suite running with the new name at load → refused':
		startedRow('test.describe.concurrent'),
	'a `for ... of` head of another case assigning the new name to a member → refused': {
		test: textOf(
			FRESH_IMPORT,
			VITEST,
			'const held: { value: unknown } = { value: 0 }',
			"it('sets', () => {",
			'\tfor (held.value of [FRESH]);',
			'})',
			"it('reads', () => {",
			'\texpect(held.value).toBe(7)',
			'})',
		),
		cases: { sets: { kind: 'passes' }, reads: NAMED },
	},
	'a destructured `for ... of` head of another case assigning the new name to a member → refused': {
		test: textOf(
			FRESH_IMPORT,
			VITEST,
			'const held: { v: unknown } = { v: 0 }',
			"it('sets', () => {",
			'\tfor ({ v: held.v } of [{ v: FRESH }]);',
			'})',
			"it('reads', () => {",
			'\texpect(held.v).toBe(7)',
			'})',
		),
		cases: { sets: { kind: 'passes' }, reads: NAMED },
	},
	'a member of a table row assigned the new name in another case → refused': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			'const ROWS: { wanted: unknown }[] = [{ wanted: 1 }]',
			"it('sets', () => {",
			'\tROWS[0].wanted = FRESH',
			'})',
			"it.each(ROWS)('row %#', ({ wanted }) => {",
			'\texpect(add(3, 4)).toBe(wanted)',
			'})',
		),
		cases: { sets: { kind: 'passes' }, 'row 0': NAMED },
	},
	'a hook of a sibling suite built at load from the new name → refused': {
		test: textOf(
			FRESH_IMPORT,
			STATE_IMPORT,
			VITEST,
			'const hooked = (value: unknown) => {',
			'\tstart(value)',
			'\treturn () => {}',
			'}',
			"describe('sibling', () => {",
			'\tbeforeEach(hooked(FRESH))',
			"\tit('other', () => {})",
			'})',
			"it('reads', () => {",
			'\texpect(started()).toBe(7)',
			'})',
		),
		cases: { reads: NAMED },
	},
}

export const SIBLING_TABLE_ROWS: Record<string, ReachRow> = {
	'a computed table of a sibling test built from the new name → refused': {
		test: textOf(
			ADD_IMPORT,
			FRESH_IMPORT,
			VITEST,
			"it.each([FRESH].map((value) => ({ value })))('other %#', () => {})",
			...NEIGHBOUR_LINES,
		),
		cases: { neighbour: REFUSED },
	},
}
