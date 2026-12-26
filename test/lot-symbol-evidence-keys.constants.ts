/** The fixtures of the rows that read the keys a lot adds to an exported object: whole texts. */
import { textOf } from './lot-symbol-evidence-fixtures.ts'

import type { EvidenceCase } from './lot-symbol-evidence-fixtures.types.ts'
import type { KeyedEvidence, KeyedEvidenceCase } from './lot-symbol-evidence-keys.types.ts'

const VITEST = "import { it } from 'vitest'"

const TEST_FILE = 'src/a.test.ts'
const HELPER_FILE = 'src/helper.ts'
const MODULE_FILE = 'src/mod.ts'
const NEW_FILE = 'src/new.ts'

/** The one entry of a test file that reads keys, and no new name, of the modified module. */
function keysOfModule(...keys: string[]): KeyedEvidence {
	return [{ file: TEST_FILE, target: MODULE_FILE, names: [], keys, entirelyNew: false }]
}

/** A modified module, its two texts, and the test file that reads it. */
function moduleCase(params: {
	test: string
	base: string
	lot: string
	keys: string[]
}): KeyedEvidenceCase {
	const { test, base, lot, keys } = params
	return {
		files: { [TEST_FILE]: test },
		targets: [MODULE_FILE],
		base: { [MODULE_FILE]: base },
		lot: { [MODULE_FILE]: lot },
		expected: keysOfModule(...keys),
	}
}

const LINES_BASE_TEXT = textOf("export const LINES = { old: 'a' } as const")
const LINES_LOT_TEXT = textOf("export const LINES = { old: 'a', fresh: 'f' } as const")
const LINES_IMPORT = "import { LINES } from './mod.ts'"

export const ADDED_KEY_CASES: Record<string, KeyedEvidenceCase> = {
	'a key added to an `as const` object → the dotted key, no name': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, 'const read = [LINES.fresh, LINES.old]'),
		base: LINES_BASE_TEXT,
		lot: LINES_LOT_TEXT,
		keys: ['LINES.fresh'],
	}),
	'a key added to a nested object literal → the whole path': moduleCase({
		test: textOf("import { O } from './mod.ts'", VITEST, 'const read = [O.n.y, O.n.x]'),
		base: textOf('export const O = { n: { x: 1 } }'),
		lot: textOf('export const O = { n: { x: 1, y: 2 } }'),
		keys: ['O.n.y'],
	}),
	'a member added to an enum → the enum member': moduleCase({
		test: textOf("import { E } from './mod.ts'", VITEST, 'const read = [E.C, E.A]'),
		base: textOf('export enum E {', '\tA,', '\tB,', '}'),
		lot: textOf('export enum E {', '\tA,', '\tB,', '\tC,', '}'),
		keys: ['E.C'],
	}),
	'a member of an added key read → the added key': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, 'const read = LINES.fresh.length'),
		base: LINES_BASE_TEXT,
		lot: LINES_LOT_TEXT,
		keys: ['LINES.fresh'],
	}),
	'a read through an added object → the path down to the first key the base lacks': moduleCase({
		test: textOf("import { O } from './mod.ts'", VITEST, 'const read = O.n.x'),
		base: textOf('export const O = { a: 1 }'),
		lot: textOf('export const O = { a: 1, n: { x: 1 } }'),
		keys: ['O.n'],
	}),
}

export const READ_SHAPE_CASES: Record<string, KeyedEvidenceCase> = {
	'a key read by a string element → the dotted key': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, "const read = LINES['fresh']"),
		base: LINES_BASE_TEXT,
		lot: LINES_LOT_TEXT,
		keys: ['LINES.fresh'],
	}),
	'a key read through an optional chain → the dotted key': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, 'const read = LINES?.fresh'),
		base: LINES_BASE_TEXT,
		lot: LINES_LOT_TEXT,
		keys: ['LINES.fresh'],
	}),
	'a key read by destructuring → the dotted key': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, 'const { fresh } = LINES'),
		base: LINES_BASE_TEXT,
		lot: LINES_LOT_TEXT,
		keys: ['LINES.fresh'],
	}),
	'a key read from a renamed import → the key under its exported name': moduleCase({
		test: textOf("import { LINES as L } from './mod.ts'", VITEST, 'const read = L.fresh'),
		base: LINES_BASE_TEXT,
		lot: LINES_LOT_TEXT,
		keys: ['LINES.fresh'],
	}),
	'a key destructured under another local name → the dotted key': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, 'const { fresh: picked } = LINES'),
		base: LINES_BASE_TEXT,
		lot: LINES_LOT_TEXT,
		keys: ['LINES.fresh'],
	}),
	'a key read through a namespace import → the key under its exported name': moduleCase({
		test: textOf("import * as L from './mod.ts'", VITEST, 'const read = L.LINES.fresh'),
		base: LINES_BASE_TEXT,
		lot: LINES_LOT_TEXT,
		keys: ['LINES.fresh'],
	}),
	'a key read through parentheses, `as`, `satisfies` and `!` → the dotted key': moduleCase({
		test: textOf(
			LINES_IMPORT,
			VITEST,
			'const read = ((LINES as Record<string, string>)! satisfies object).fresh',
		),
		base: LINES_BASE_TEXT,
		lot: LINES_LOT_TEXT,
		keys: ['LINES.fresh'],
	}),
	'an object written with `satisfies` → the added key': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, 'const read = LINES.fresh'),
		base: textOf("export const LINES = { old: 'a' } satisfies Record<string, string>"),
		lot: textOf("export const LINES = { old: 'a', fresh: 'f' } satisfies Record<string, string>"),
		keys: ['LINES.fresh'],
	}),
	'an annotated object → the added key': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, 'const read = LINES.fresh'),
		base: textOf("export const LINES: Record<string, string> = { old: 'a' }"),
		lot: textOf("export const LINES: Record<string, string> = { old: 'a', fresh: 'f' }"),
		keys: ['LINES.fresh'],
	}),
	'an object exported under another name → the key under its exported name': moduleCase({
		test: textOf("import { ROWS } from './mod.ts'", VITEST, 'const read = ROWS.fresh'),
		base: textOf("const LINES = { old: 'a' }", 'export { LINES as ROWS }'),
		lot: textOf("const LINES = { old: 'a', fresh: 'f' }", 'export { LINES as ROWS }'),
		keys: ['ROWS.fresh'],
	}),
}

export const HELPER_KEY_CASES: Record<string, KeyedEvidenceCase> = {
	'a helper reads the added key → the entry names the helper': {
		files: {
			[TEST_FILE]: textOf("import { build } from './helper.ts'", VITEST),
			[HELPER_FILE]: textOf(LINES_IMPORT, 'export const build = () => LINES.fresh'),
		},
		targets: [MODULE_FILE],
		base: { [MODULE_FILE]: LINES_BASE_TEXT },
		lot: { [MODULE_FILE]: LINES_LOT_TEXT },
		expected: [
			{
				file: HELPER_FILE,
				target: MODULE_FILE,
				names: [],
				keys: ['LINES.fresh'],
				entirelyNew: false,
			},
		],
	},
}

export const WRITTEN_KEY_CASES: Record<string, KeyedEvidenceCase> = {
	'a lot object spreading another, a key written beside it → the written key only': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, 'const read = [LINES.fresh, LINES.hidden]'),
		base: textOf("export const LINES = { old: 'a' }"),
		lot: textOf("const MORE = { hidden: 'h' }", "export const LINES = { ...MORE, fresh: 'f' }"),
		keys: ['LINES.fresh'],
	}),
	'a base object with shorthand, method and accessor members → the added key only': moduleCase({
		test: textOf(
			LINES_IMPORT,
			VITEST,
			'const read = [LINES.old, LINES.say, LINES.size, LINES.fresh]',
		),
		base: textOf(
			"const old = 'a'",
			'export const LINES = {',
			'\told,',
			'\tsay() {',
			'\t\treturn old',
			'\t},',
			'\tget size() {',
			'\t\treturn 1',
			'\t},',
			'}',
		),
		lot: textOf(
			'export const LINES = {',
			"\told: 'b',",
			"\tsay: () => 'b',",
			'\tsize: 2,',
			"\tfresh: 'f',",
			'}',
		),
		keys: ['LINES.fresh'],
	}),
	'shorthand, method and accessor members the lot adds → each is a written key': moduleCase({
		test: textOf(LINES_IMPORT, VITEST, 'const read = [LINES.fresh, LINES.shout, LINES.width]'),
		base: textOf("const fresh = 'f'", "export const LINES = { old: 'a' }"),
		lot: textOf(
			"const fresh = 'f'",
			'export const LINES = {',
			"\told: 'a',",
			'\tfresh,',
			'\tshout() {',
			'\t\treturn fresh',
			'\t},',
			'\tget width() {',
			'\t\treturn 1',
			'\t},',
			'}',
		),
		keys: ['LINES.fresh', 'LINES.shout', 'LINES.width'],
	}),
}

const BESIDE_IMPORT = "import { KNOWN, O } from './mod.ts'"
const KNOWN_BASE_LINE = 'export const KNOWN = { a: 1 }'
const KNOWN_LOT_LINE = 'export const KNOWN = { a: 1, fresh: 2 }'
const BESIDE_TEST_TEXT = textOf(BESIDE_IMPORT, VITEST, 'const read = [O.b, KNOWN.fresh]')

export const OPEN_BASE_CASES: Record<string, KeyedEvidenceCase> = {
	'a base object with a spread may hold the key → the derivable key only': moduleCase({
		test: BESIDE_TEST_TEXT,
		base: textOf('const MORE = { b: 1 }', 'export const O = { ...MORE, a: 1 }', KNOWN_BASE_LINE),
		lot: textOf(
			'const MORE = { b: 1 }',
			'export const O = { ...MORE, a: 1, b: 2 }',
			KNOWN_LOT_LINE,
		),
		keys: ['KNOWN.fresh'],
	}),
	'a base object with a computed key may hold the key → the derivable key only': moduleCase({
		test: BESIDE_TEST_TEXT,
		base: textOf("const KEY = 'b'", 'export const O = { [KEY]: 1, a: 1 }', KNOWN_BASE_LINE),
		lot: textOf("const KEY = 'c'", 'export const O = { [KEY]: 1, a: 1, b: 2 }', KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
	'a base object assigned to in its module → the derivable key only': moduleCase({
		test: BESIDE_TEST_TEXT,
		base: textOf('export const O: Record<string, number> = { a: 1 }', 'O.b = 2', KNOWN_BASE_LINE),
		lot: textOf('export const O: Record<string, number> = { a: 1, b: 2 }', KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
	'a base object given to `Object.assign` → the derivable key only': moduleCase({
		test: BESIDE_TEST_TEXT,
		base: textOf('export const O = { a: 1 }', 'Object.assign(O, { b: 2 })', KNOWN_BASE_LINE),
		lot: textOf('export const O = { a: 1, b: 2 }', KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
	'a base object given to `Object.defineProperty` → the derivable key only': moduleCase({
		test: BESIDE_TEST_TEXT,
		base: textOf(
			'export const O = { a: 1 }',
			"Object.defineProperty(O, 'b', { value: 2 })",
			KNOWN_BASE_LINE,
		),
		lot: textOf('export const O = { a: 1, b: 2 }', KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
	'a base enum declared twice holds the members of both → the derivable key only': moduleCase({
		test: textOf(
			"import { E, KNOWN } from './mod.ts'",
			VITEST,
			'const read = [E.A, E.B, KNOWN.fresh]',
		),
		base: textOf(
			'export enum E {',
			'\tA,',
			'}',
			'export enum E {',
			'\tB = 1,',
			'}',
			KNOWN_BASE_LINE,
		),
		lot: textOf('export enum E {', '\tA,', '\tB,', '}', KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
	'a base object passed through a call → the derivable key only': moduleCase({
		test: BESIDE_TEST_TEXT,
		base: textOf('export const O = Object.freeze({ a: 1, b: 2 })', KNOWN_BASE_LINE),
		lot: textOf('export const O = { a: 1, b: 2 }', KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
	'a base object that is an alias of another → the derivable key only': moduleCase({
		test: BESIDE_TEST_TEXT,
		base: textOf('const MORE = { a: 1, b: 2 }', 'export const O = MORE', KNOWN_BASE_LINE),
		lot: textOf('export const O = { a: 1, b: 2 }', KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
	'a base object assigned to under its local name, exported under another → the derivable key only':
		moduleCase({
			test: textOf(
				"import { KNOWN, ROWS } from './mod.ts'",
				VITEST,
				'const read = [ROWS.b, KNOWN.fresh]',
			),
			base: textOf(
				'const LINES: Record<string, number> = { a: 1 }',
				'LINES.b = 2',
				'export { LINES as ROWS }',
				KNOWN_BASE_LINE,
			),
			lot: textOf(
				'const LINES: Record<string, number> = { a: 1, b: 2 }',
				'export { LINES as ROWS }',
				KNOWN_LOT_LINE,
			),
			keys: ['KNOWN.fresh'],
		}),
	'a nested base object assigned to in its module → the derivable key only': moduleCase({
		test: textOf(
			"import { KNOWN, O } from './mod.ts'",
			VITEST,
			'const read = [O.n.y, KNOWN.fresh]',
		),
		base: textOf(
			'export const O: { n: Record<string, number> } = { n: { x: 1 } }',
			'O.n.y = 2',
			KNOWN_BASE_LINE,
		),
		lot: textOf(
			'export const O: { n: Record<string, number> } = { n: { x: 1, y: 2 } }',
			KNOWN_LOT_LINE,
		),
		keys: ['KNOWN.fresh'],
	}),
}

const O_IMPORT = "import { O } from './mod.ts'"
const O_BASE_TEXT = textOf('export const O: Record<string, unknown> = { a: 1 }')
const O_LOT_TEXT = textOf('export const O: Record<string, unknown> = { a: 1, b: 2, fresh: 3 }')

/** Statements that give no evidence of `O.b`, beside the derivable read of `O.fresh`. */
function besideFresh(...lines: string[]): KeyedEvidenceCase {
	return moduleCase({
		test: textOf(O_IMPORT, VITEST, ...lines, 'const read = O.fresh'),
		base: O_BASE_TEXT,
		lot: O_LOT_TEXT,
		keys: ['O.fresh'],
	})
}

export const NOT_A_READ_CASES: Record<string, KeyedEvidenceCase> = {
	'a key written → the derivable key only': besideFresh('O.b = 5'),
	'a key deleted → the derivable key only': besideFresh('delete O.b'),
	'a key destructured with a default → the derivable key only': besideFresh('const { b = 2 } = O'),
	'a key named in a type position → the derivable key only': besideFresh('type B = typeof O.b'),
	'a member every object has, written by the lot → the derivable key only': moduleCase({
		test: textOf(O_IMPORT, VITEST, 'const read = [O.toString, O.fresh]'),
		base: textOf('export const O = { a: 1 }'),
		lot: textOf("export const O = { a: 1, fresh: 3, toString: () => 'o' }"),
		keys: ['O.fresh'],
	}),
}

export const UNNAMED_KEY_CASES: Record<string, KeyedEvidenceCase> = {
	'an object read by a dynamic key → the derivable key only': besideFresh(
		"const key = 'b'",
		'const picked = O[key]',
	),
	'an object read whole → the derivable key only': besideFresh('const all = Object.keys(O)'),
	'a key neither text writes → the derivable key only': besideFresh('const missing = O.nowhere'),
	'an element of an array the lot extends → the derivable key only': moduleCase({
		test: textOf(
			"import { KNOWN, LIST } from './mod.ts'",
			VITEST,
			"const read = [LIST['1'], KNOWN.fresh]",
		),
		base: textOf("export const LIST = ['a']", KNOWN_BASE_LINE),
		lot: textOf("export const LIST = ['a', 'b']", KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
	'a key the base writes with another value → the derivable key only': moduleCase({
		test: textOf(O_IMPORT, VITEST, 'const read = [O.a, O.fresh]'),
		base: textOf('export const O = { a: 1 }'),
		lot: textOf('export const O = { a: 2, fresh: 3 }'),
		keys: ['O.fresh'],
	}),
}

export const NAME_AND_KEY_CASES: Record<string, KeyedEvidenceCase> = {
	'new names and keys of a modified target, an entirely new one beside it → one entry each, keys sorted and unique, none on the new target':
		{
			files: {
				[TEST_FILE]: textOf(
					"import { LINES, NEW } from './mod.ts'",
					"import { TABLE } from './new.ts'",
					VITEST,
					'const read = [LINES.zeta, NEW.row, LINES.alpha, LINES.zeta, TABLE.row]',
				),
			},
			targets: [MODULE_FILE, NEW_FILE],
			base: { [MODULE_FILE]: LINES_BASE_TEXT },
			lot: {
				[MODULE_FILE]: textOf(
					"export const LINES = { old: 'a', zeta: 'z', alpha: 'y' } as const",
					'export const NEW = { row: 2 }',
				),
				[NEW_FILE]: textOf('export const TABLE = { row: 1 }'),
			},
			expected: [
				{
					file: TEST_FILE,
					target: MODULE_FILE,
					names: ['NEW'],
					keys: ['LINES.alpha', 'LINES.zeta'],
					entirelyNew: false,
				},
				{ file: TEST_FILE, target: NEW_FILE, names: ['TABLE'], entirelyNew: true },
			],
		},
}

/** The printed lines of entries that hold keys. */
export const LINE_CASES: Record<string, { evidence: KeyedEvidence; expected: string[] }> = {
	'names and keys → one line, the names first': {
		evidence: [
			{
				file: TEST_FILE,
				target: MODULE_FILE,
				names: ['NEW'],
				keys: ['LINES.fresh'],
				entirelyNew: false,
			},
		],
		expected: [
			'  cannot run at base: src/a.test.ts reads NEW, LINES.fresh of src/mod.ts, which the lot adds',
		],
	},
	'every export and a key → the line names its exports alone': {
		evidence: [
			{
				file: TEST_FILE,
				target: MODULE_FILE,
				names: ['*'],
				keys: ['LINES.fresh'],
				entirelyNew: false,
			},
		],
		expected: [
			'  cannot run at base: src/a.test.ts reads its exports of src/mod.ts, which the lot adds',
		],
	},
	'keys and no name → the keys alone': {
		evidence: keysOfModule('LINES.fresh', 'O.n.y'),
		expected: [
			'  cannot run at base: src/a.test.ts reads LINES.fresh, O.n.y of src/mod.ts, which the lot adds',
		],
	},
}

const NESTED_TEST_TEXT = textOf(BESIDE_IMPORT, VITEST, 'const read = [O.n.y, KNOWN.fresh]')
const MEMBER_TEST_TEXT = textOf(BESIDE_IMPORT, VITEST, 'const read = [O.C, KNOWN.fresh]')
const ENUM_LOT_TEXT = textOf('export enum O {', '\tA,', '\tC = 5,', '}', KNOWN_LOT_LINE)

export const HELD_BY_THE_BASE_CASES: Record<string, KeyedEvidenceCase> = {
	'a nested key a later spread of the base object may hold → the derivable key only': moduleCase({
		test: NESTED_TEST_TEXT,
		base: textOf(
			'const M = { n: { x: 1, y: 2 } }',
			'export const O = { n: { x: 1 }, ...M }',
			KNOWN_BASE_LINE,
		),
		lot: textOf('export const O = { n: { x: 1, y: 2 } }', KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
	'a nested key a later computed key of the base object may hold → the derivable key only':
		moduleCase({
			test: NESTED_TEST_TEXT,
			base: textOf(
				"const K = 'n'",
				'export const O = { n: { x: 1 }, [K]: { x: 1, y: 2 } }',
				KNOWN_BASE_LINE,
			),
			lot: textOf('export const O = { n: { x: 1, y: 2 } }', KNOWN_LOT_LINE),
			keys: ['KNOWN.fresh'],
		}),
	'a member a base enum writes by a computed name → the derivable key only': moduleCase({
		test: MEMBER_TEST_TEXT,
		base: textOf('export enum O {', '\tA,', "\t['C'] = 5,", '}', KNOWN_BASE_LINE),
		lot: ENUM_LOT_TEXT,
		keys: ['KNOWN.fresh'],
	}),
	'a member a namespace merged with a base enum exports → the derivable key only': moduleCase({
		test: MEMBER_TEST_TEXT,
		base: textOf(
			'export enum O {',
			'\tA,',
			'}',
			'export namespace O {',
			'\texport const C = 5',
			'}',
			KNOWN_BASE_LINE,
		),
		lot: ENUM_LOT_TEXT,
		keys: ['KNOWN.fresh'],
	}),
	'a key a base destructuring assignment writes → the derivable key only': moduleCase({
		test: BESIDE_TEST_TEXT,
		base: textOf('export const O = { a: 1 }', ';[O.b] = [2]', KNOWN_BASE_LINE),
		lot: textOf('export const O = { a: 1, b: 2 }', KNOWN_LOT_LINE),
		keys: ['KNOWN.fresh'],
	}),
}

const ADDED_KEY_TEST_TEXT = textOf(LINES_IMPORT, VITEST, 'const read = LINES.fresh')

export const NO_EVIDENCE_CASES: Record<string, EvidenceCase> = {
	'a base text with a syntax error → none': {
		files: { [TEST_FILE]: ADDED_KEY_TEST_TEXT },
		targets: [MODULE_FILE],
		base: { [MODULE_FILE]: textOf("export const LINES = { old: 'a' }", 'export const =') },
		lot: { [MODULE_FILE]: LINES_LOT_TEXT },
		expected: undefined,
	},
	'a lot text with a syntax error → none': {
		files: { [TEST_FILE]: ADDED_KEY_TEST_TEXT },
		targets: [MODULE_FILE],
		base: { [MODULE_FILE]: LINES_BASE_TEXT },
		lot: {
			[MODULE_FILE]: textOf("export const LINES = { old: 'a', fresh: 'f' }", 'export const ='),
		},
		expected: undefined,
	},
	'a base object given to `Object.defineProperties` → none': {
		files: { [TEST_FILE]: textOf(O_IMPORT, VITEST, 'const read = O.b') },
		targets: [MODULE_FILE],
		base: {
			[MODULE_FILE]: textOf(
				'export const O = { a: 1 }',
				'Object.defineProperties(O, { b: { value: 2 } })',
			),
		},
		lot: { [MODULE_FILE]: textOf('export const O = { a: 1, b: 2 }') },
		expected: undefined,
	},
}
