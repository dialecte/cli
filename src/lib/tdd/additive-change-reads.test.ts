import { lackingReadNamesOf } from './additive-change.ts'

import { describe, expect, it } from 'vitest'

describe('targetsLackingReadNames', () => {
	const FILE = 'src/add.test.ts'
	const LIMITS = 'src/limits.constants.ts'
	const EXTRA = 'src/extra.constants.ts'
	const BASE = 'export const BASE_LIMIT = 9\n'
	const LOT = 'export const BASE_LIMIT = 8\nexport const LIMITS = 1\n'
	const NAMESPACE = "import * as L from './limits.constants.ts'"
	const TAIL = "import { describe, expect, it } from 'vitest'"

	/** A test file of the namespace import and `lines`, each line a statement. */
	function namespaceTest(...lines: string[]): string {
		return [NAMESPACE, TAIL, ...lines, ''].join('\n')
	}

	const CASES: Record<
		string,
		{
			text: string
			targets?: string[]
			/** The texts of the declined files on the base and in the lot, by file; the limits file as BASE and LOT unless given. */
			files?: Record<string, { base: string; lot: string }>
			expected: string[]
		}
	> = {
		'U-1: a named import of a name the base lacks, its .js specifier mapped → the file': {
			text: ["import { LIMITS } from './limits.constants.js'", TAIL, ''].join('\n'),
			expected: [LIMITS],
		},
		'U-2: a base name, a type-only name and a non-relative import → none': {
			text: [
				"import { BASE_LIMIT } from './limits.constants.ts'",
				"import type { LIMITS } from './limits.constants.ts'",
				"import { x } from 'vitest'",
				'',
			].join('\n'),
			expected: [],
		},
		'U-3: L.LIMITS read → the file': {
			text: namespaceTest('const a = L.LIMITS'),
			expected: [LIMITS],
		},
		'U-4a: L?.LIMITS read → the file': {
			text: namespaceTest('const a = L?.LIMITS'),
			expected: [LIMITS],
		},
		"U-4b: L['LIMITS'] read → the file": {
			text: namespaceTest("const a = L['LIMITS']"),
			expected: [LIMITS],
		},
		'U-4c: L[`LIMITS`] read → the file': {
			text: namespaceTest('const a = L[`LIMITS`]'),
			expected: [LIMITS],
		},
		'U-5a: destructuring a name the base lacks, renamed → the file': {
			text: namespaceTest('const { LIMITS: limits } = L'),
			expected: [LIMITS],
		},
		'U-5b: destructuring a base name → none': {
			text: namespaceTest('const { BASE_LIMIT } = L'),
			expected: [],
		},
		'U-6: only L.BASE_LIMIT read → none': {
			text: namespaceTest('const a = L.BASE_LIMIT'),
			expected: [],
		},
		'U-7: the namespace passed on whole → the file': {
			text: namespaceTest('expect(L).toEqual({})'),
			expected: [LIMITS],
		},
		'U-8: the namespace passed on whole, the lot adding no name → none': {
			text: namespaceTest('expect(L).toEqual({})'),
			files: { [LIMITS]: { base: BASE, lot: 'export const BASE_LIMIT = 8\n' } },
			expected: [],
		},
		'U-8b: the namespace passed on whole, the lot text holding an export star → the file': {
			text: namespaceTest('expect(L).toEqual({})'),
			files: {
				[LIMITS]: {
					base: BASE,
					lot: "export const BASE_LIMIT = 8\nexport * from './extra.constants.ts'\n",
				},
			},
			expected: [LIMITS],
		},
		'U-9a: an element read by a variable key → the file': {
			text: namespaceTest("const key = 'BASE_LIMIT'", 'const a = L[key]'),
			expected: [LIMITS],
		},
		'U-9b: destructuring with a rest element → the file': {
			text: namespaceTest('const { BASE_LIMIT, ...rest } = L'),
			expected: [LIMITS],
		},
		'U-9c: an element read by a number → the file': {
			text: namespaceTest('const a = L[0]'),
			expected: [LIMITS],
		},
		'U-10: the namespace only in type positions of a value type → none': {
			text: namespaceTest('const n: typeof L.LIMITS = 1', 'type T = typeof L.LIMITS'),
			expected: [],
		},
		'U-10b: a class extending a namespace member → the file': {
			text: namespaceTest('class C extends L.Base {}'),
			files: {
				[LIMITS]: { base: BASE, lot: 'export const BASE_LIMIT = 8\nexport class Base {}\n' },
			},
			expected: [LIMITS],
		},
		'U-10c: an instantiation expression of a namespace member → the file': {
			text: namespaceTest('const m = L.make<number>'),
			files: {
				[LIMITS]: {
					base: BASE,
					lot: 'export const BASE_LIMIT = 8\nexport function make<T>(): T[] { return [] }\n',
				},
			},
			expected: [LIMITS],
		},
		'U-10d: implements and interface extends of a namespace member only → none': {
			text: namespaceTest('class D implements L.Shape {}', 'interface I extends L.Shape {}'),
			files: {
				[LIMITS]: { base: BASE, lot: 'export const BASE_LIMIT = 8\nexport interface Shape {}\n' },
			},
			expected: [],
		},
		'U-11: a type-only namespace import → none': {
			text: [
				"import type * as L from './limits.constants.ts'",
				TAIL,
				'type T = typeof L.LIMITS',
				'',
			].join('\n'),
			expected: [],
		},
		'U-12: a local shadowing the namespace, its member read counted → the file': {
			text: namespaceTest(
				'const a = L.BASE_LIMIT',
				'function f() { const L = { LIMITS: 1 }; return L.LIMITS }',
			),
			expected: [LIMITS],
		},
		'U-12b: a local shadowing the namespace, its declaration not a read → none': {
			text: namespaceTest(
				'const a = L.BASE_LIMIT',
				'function f() { const L = { BASE_LIMIT: 1 }; return L.BASE_LIMIT }',
			),
			expected: [],
		},
		'U-13: a namespace import never referenced → none': {
			text: namespaceTest('const a = 1'),
			expected: [],
		},
		'U-14: a base export star, a named import of a new name → none (the guard)': {
			text: ["import { GLOBAL } from './limits.constants.ts'", TAIL, ''].join('\n'),
			files: {
				[LIMITS]: {
					base: "export * from './global.constants.ts'\nexport const BASE_LIMIT = 9\n",
					lot: "export * from './global.constants.ts'\nexport const BASE_LIMIT = 8\n",
				},
			},
			expected: [],
		},
		'U-14b: a base export star, an L.LIMITS read → none': {
			text: namespaceTest('const a = L.LIMITS'),
			files: {
				[LIMITS]: {
					base: "export * from './global.constants.ts'\nexport const BASE_LIMIT = 9\n",
					lot: "export * from './global.constants.ts'\nexport const BASE_LIMIT = 8\n",
				},
			},
			expected: [],
		},
		'U-15: a base text that does not parse, a named import of a new name → none': {
			text: ["import { LIMITS } from './limits.constants.ts'", TAIL, ''].join('\n'),
			files: { [LIMITS]: { base: 'export const = \n', lot: LOT } },
			expected: [],
		},
		'U-16: a lot text that does not parse, the namespace passed on whole → the file': {
			text: namespaceTest('expect(L).toEqual({})'),
			files: { [LIMITS]: { base: BASE, lot: 'export const = \n' } },
			expected: [LIMITS],
		},
		'U-17: two declined files, only the second one read lacking → the second': {
			text: [
				NAMESPACE,
				"import * as X from './extra.constants.ts'",
				TAIL,
				'const a = L.BASE_LIMIT',
				'const b = X.EXTRA',
				'',
			].join('\n'),
			targets: [LIMITS, EXTRA],
			files: {
				[EXTRA]: {
					base: 'export const EXTRA_BASE = 1\n',
					lot: 'export const EXTRA_BASE = 2\nexport const EXTRA = 3\n',
				},
			},
			expected: [EXTRA],
		},
		'U-18: name positions only, beside L.BASE_LIMIT → none': {
			text: namespaceTest(
				'const a = L.BASE_LIMIT',
				'const { L: v } = other',
				'const o = { L: 1 }',
				'other.L',
				'class K { L = 1 }',
				'enum E { L = 1 }',
				'L: for (;;) break L',
				'export { v as L }',
			),
			expected: [],
		},
	}

	it.each(Object.entries(CASES))('%s', (_title, row) => {
		const files: Record<string, { base: string; lot: string }> = {
			[LIMITS]: { base: BASE, lot: LOT },
			...row.files,
		}
		expect([
			...lackingReadNamesOf({
				file: FILE,
				text: row.text,
				targets: row.targets ?? [LIMITS],
				baseTextOf: (target) => files[target]?.base ?? '',
				lotTextOf: (target) => files[target]?.lot ?? '',
			}).keys(),
		]).toEqual(row.expected)
	})

	it('R11b: a named read of a lacking name → the declined target; a side-effect import → none', () => {
		function declinedOf(text: string): string[] {
			return [
				...lackingReadNamesOf({
					file: FILE,
					text,
					targets: [LIMITS],
					baseTextOf: () => BASE,
					lotTextOf: () => LOT,
				}).keys(),
			]
		}
		expect([
			declinedOf(["import { LIMITS } from './limits.constants.ts'", TAIL, ''].join('\n')),
			declinedOf(["import './limits.constants.ts'", TAIL, ''].join('\n')),
		]).toEqual([[LIMITS], []])
	})
})
