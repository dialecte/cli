import { isAdditiveChange } from './additive-change.ts'

import { describe, expect, it } from 'vitest'

import type { AdditiveChange } from './additive-change.types.ts'

describe('isAdditiveChange', () => {
	const FILE = 'src/limits.constants.ts'
	/** The exact paths the base copy and the overlay set hold. */
	const HELD = ['src/known.ts', 'src/new.constants.ts']

	const CASES: Record<
		string,
		{
			file?: string
			held?: string[]
			baseText: string
			lotText: string
			/** A subset of the verdict: `additive`, `reason`, and `baseExports` where pinned. */
			expected: Partial<AdditiveChange> & { additive: boolean }
		}
	> = {
		'1: adds an export const → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport const B = 2\n`,
			expected: { additive: true, baseExports: ['A'] },
		},
		'2: adds an exported type → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport type Kind = 'a' | 'b'\n`,
			expected: { additive: true },
		},
		'3: adds an exported interface → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport interface Shape {\n\tname: string\n}\n`,
			expected: { additive: true },
		},
		'4: adds an export and an import of a file on base → additive': {
			baseText: `export const A = 1\n`,
			lotText: `import { K } from './known.ts'\n\nexport const A = 1\nexport const B = K\n`,
			expected: { additive: true },
		},
		'5: adds an import of a file neither on base nor overlaid → not, import': {
			baseText: `export const A = 1\n`,
			lotText: `import { K } from './missing.ts'\n\nexport const A = 1\nexport const B = K\n`,
			expected: { additive: false, reason: 'import' },
		},
		'6: adds an import of a file that is overlaid → additive': {
			baseText: `export const A = 1\n`,
			lotText: `import { N } from './new.constants.ts'\n\nexport const A = 1\nexport const B = N\n`,
			expected: { additive: true },
		},
		'7: changes the value of an existing export → not, changed': {
			baseText: `export const LIMIT = 1\n`,
			lotText: `export const LIMIT = 2\n`,
			expected: { additive: false, reason: 'changed', baseExports: ['LIMIT'] },
		},
		'8: removes an existing export → not, removed': {
			baseText: `export const A = 1\nexport const B = 2\n`,
			lotText: `export const A = 1\n`,
			expected: { additive: false, reason: 'removed', baseExports: ['A', 'B'] },
		},
		'9: edits only a comment and a doc comment on an existing export → additive': {
			baseText: `// the limit\nexport const LIMIT = 1\n`,
			lotText: `/** The limit, in rows. */\nexport const LIMIT = 1\n`,
			expected: { additive: true },
		},
		"10: reformats an existing export's own text → not, changed": {
			baseText: `export const A = {a:1}\n`,
			lotText: `export const A = { a: 1 }\n`,
			expected: { additive: false, reason: 'changed' },
		},
		'11: reorders existing exports and adds one → additive': {
			baseText: `export const A = 1\nexport const B = 2\n`,
			lotText: `export const B = 2\nexport const A = 1\nexport const C = 3\n`,
			expected: { additive: true },
		},
		'12: changes a non-exported statement → not, changed': {
			baseText: `const secret = 1\nexport const A = secret\n`,
			lotText: `const secret = 2\nexport const A = secret\n`,
			expected: { additive: false, reason: 'changed', baseExports: ['A'] },
		},
		'13: adds a re-export whose target resolves → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport * from './known.ts'\n`,
			expected: { additive: true },
		},
		'14: adds a re-export whose target does not resolve → not, import': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport * from './missing.ts'\n`,
			expected: { additive: false, reason: 'import' },
		},
		'15: an unchanged default export plus an added named export → additive': {
			baseText: `export default { a: 1 }\n`,
			lotText: `export default { a: 1 }\nexport const B = 2\n`,
			expected: { additive: true },
		},
		'16: a changed default export → not, changed': {
			baseText: `export default { a: 1 }\n`,
			lotText: `export default { a: 2 }\n`,
			expected: { additive: false, reason: 'changed' },
		},
		'17: an existing multi-declarator export plus c as its own statement → additive': {
			baseText: `export const a = 1, b = 2\n`,
			lotText: `export const a = 1, b = 2\nexport const c = 3\n`,
			expected: { additive: true, baseExports: ['a', 'b'] },
		},
		'18: an exported enum, a class and a function byte-identical plus a new export → additive': {
			baseText: `export enum State {
	Open = 'open',
}

export class Box {
	size = 1
}

export function double(value: number): number {
	return value * 2
}
`,
			lotText: `export enum State {
	Open = 'open',
}

export class Box {
	size = 1
}

export function double(value: number): number {
	return value * 2
}

export const EXTRA = 3
`,
			expected: { additive: true },
		},
		'19: a base with no statements gains an export → additive': {
			baseText: ``,
			lotText: `export const A = 1\n`,
			expected: { additive: true, baseExports: [] },
		},
		'20: a lot text with a syntax error → not, syntax': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport const = \n`,
			expected: { additive: false, reason: 'syntax', baseExports: ['A'] },
		},
		'21a: nested folder, a ../ import that resolves from the file own folder → additive': {
			file: 'src/deep/limits.constants.ts',
			baseText: `export const A = 1\n`,
			lotText: `import { K } from '../known.ts'\n\nexport const A = 1\nexport const B = K\n`,
			expected: { additive: true },
		},
		'21b: nested folder, a ../ import that does not resolve → not, import': {
			file: 'src/deep/limits.constants.ts',
			held: [],
			baseText: `export const A = 1\n`,
			lotText: `import { K } from '../known.ts'\n\nexport const A = 1\nexport const B = K\n`,
			expected: { additive: false, reason: 'import' },
		},
		'22: a base import retargeted to another module → not, import': {
			baseText: `import { A } from './known.ts'\nexport const X = A\n`,
			lotText: `import { A } from './new.constants.ts'\nexport const X = A\n`,
			expected: { additive: false, reason: 'import' },
		},
		"23: a base import's local name changed → not, import": {
			baseText: `import { A } from './known.ts'\nexport const X = A\n`,
			lotText: `import { A as B } from './known.ts'\nexport const X = B\n`,
			expected: { additive: false, reason: 'import' },
		},
		'24: a base import removed and a same-named declaration added → not, import (precedence)': {
			baseText: `import { A } from './known.ts'\nexport const X = A\n`,
			lotText: `export const A = 1\nexport const X = A\n`,
			expected: { additive: false, reason: 'import' },
		},
		'24b: an added value import whose local name is a global the base reads → not, added': {
			baseText: `export const NOW = Date.now()\n`,
			lotText: `import { Date } from './known.ts'\n\nexport const NOW = Date.now()\n`,
			expected: { additive: false, reason: 'added' },
		},
		'24c-1: an added local export list of a new declaration → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nconst b = 2\nexport { b }\n`,
			expected: { additive: true },
		},
		'24c-2: a first default export added → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport default 5\n`,
			expected: { additive: true },
		},
		'24d: a name only in a comment, a string and a property name of the base, declared by the lot → additive':
			{
				baseText: `// Pending later\nexport const A = 'Pending'\nexport const O = { Pending: 1 }\n`,
				lotText: `// Pending later\nexport const A = 'Pending'\nexport const O = { Pending: 1 }\nexport const Pending = 2\n`,
				expected: { additive: true },
			},
		'25: an added declaration named like a global the base reads → not, added': {
			baseText: `export const NOW = Date.now()\n`,
			lotText: `export const NOW = Date.now()\nexport const Date = 1\n`,
			expected: { additive: false, reason: 'added' },
		},
		'26: an added enum with the name of a base enum → not, added': {
			baseText: `export enum State {\n\tOpen = 'open',\n}\n`,
			lotText: `export enum State {\n\tOpen = 'open',\n}\nexport enum State {\n\tShut = 'shut',\n}\n`,
			expected: { additive: false, reason: 'added' },
		},
		'27: an added expression statement → not, added': {
			baseText: `export const KINDS: string[] = ['a', 'b']\n`,
			lotText: `export const KINDS: string[] = ['a', 'b']\nKINDS.push('c')\n`,
			expected: { additive: false, reason: 'added' },
		},
		'28: an added side-effect-only import → not, added': {
			baseText: `export const A = 1\n`,
			lotText: `import './known.ts'\n\nexport const A = 1\n`,
			expected: { additive: false, reason: 'added' },
		},
		'29: an added import type of a file that resolves nowhere → additive (erased)': {
			baseText: `export const A = 1\n`,
			lotText: `import type { Shape } from './missing.ts'\n\nexport const A = 1\nexport type Boxed = Shape[]\n`,
			expected: { additive: true },
		},
		'30-js: an added import of ./known.js that resolves as known.ts → additive': {
			baseText: `export const A = 1\n`,
			lotText: `import { K } from './known.js'\n\nexport const A = 1\nexport const B = K\n`,
			expected: { additive: true },
		},
		'30-index: an added import of a folder holding index.ts → additive': {
			held: ['src/folder/index.ts'],
			baseText: `export const A = 1\n`,
			lotText: `import { K } from './folder'\n\nexport const A = 1\nexport const B = K\n`,
			expected: { additive: true },
		},
		'30-bare: an added import written without an extension that resolves as the path plus .ts → additive':
			{
				baseText: `export const A = 1\n`,
				lotText: `import { K } from './known'\n\nexport const A = 1\nexport const B = K\n`,
				expected: { additive: true },
			},
		'30-mjs: an added import of ./known.mjs that resolves as known.mts → additive': {
			held: ['src/known.mts'],
			baseText: `export const A = 1\n`,
			lotText: `import { K } from './known.mjs'\n\nexport const A = 1\nexport const B = K\n`,
			expected: { additive: true },
		},
		'32-1: a base import gains a specifier → additive': {
			baseText: `import { A } from './known.ts'\nexport const X = A\n`,
			lotText: `import { A, K } from './known.ts'\nexport const X = A\nexport const Y = K\n`,
			expected: { additive: true },
		},
		'32-2: a base specifier dropped from a multi-specifier import → not, import': {
			baseText: `import { A, K } from './known.ts'\nexport const X = A\nexport const Y = K\n`,
			lotText: `import { A } from './known.ts'\nexport const X = A\nexport const Y = 2\n`,
			expected: { additive: false, reason: 'import' },
		},
		'32-3: a base import type retargeted to another module → not, import': {
			baseText: `import type { Shape } from './known.ts'\nexport type Boxed = Shape[]\n`,
			lotText: `import type { Shape } from './new.constants.ts'\nexport type Boxed = Shape[]\n`,
			expected: { additive: false, reason: 'import' },
		},
		'32-4: a base import type removed → not, import': {
			baseText: `import type { Shape } from './known.ts'\nexport type Boxed = Shape[]\n`,
			lotText: `export type Boxed = string[]\n`,
			expected: { additive: false, reason: 'import' },
		},
		'33-1: an added value import from a bare package → additive': {
			baseText: `export const A = 1\n`,
			lotText: `import { join } from 'node:path'\n\nexport const A = 1\nexport const SEP = join('a', 'b')\n`,
			expected: { additive: true },
		},
		'33-2: an added value import from a # subpath → additive': {
			baseText: `export const A = 1\n`,
			lotText: `import { thing } from '#lib/thing'\n\nexport const A = 1\nexport const B = thing\n`,
			expected: { additive: true },
		},
		'34-1: an added enum → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport enum Mode {\n\tFast = 'fast',\n}\n`,
			expected: { additive: true },
		},
		'34-2: an added function → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport function triple(value: number): number {\n\treturn value * 3\n}\n`,
			expected: { additive: true },
		},
		'34-3: an added class → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport class Crate {\n\tsize = 2\n}\n`,
			expected: { additive: true },
		},
		'34-4: an added namespace → additive': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport namespace Group {\n\texport const MEMBER = 1\n}\n`,
			expected: { additive: true },
		},
		'35: a local export list exposing a base non-exported name → not, added': {
			baseText: `const secret = 1\nexport const A = secret\n`,
			lotText: `const secret = 1\nexport const A = secret\nexport { secret }\n`,
			expected: { additive: false, reason: 'added' },
		},
		'36-1: a change and an added expression statement → not, changed (changed over added)': {
			baseText: `export const LIMIT = 1\nexport const KINDS: number[] = []\n`,
			lotText: `export const LIMIT = 2\nexport const KINDS: number[] = []\nKINDS.push(1)\n`,
			expected: { additive: false, reason: 'changed' },
		},
		'36-2: an unresolved import and a syntax error → not, syntax (syntax over import)': {
			baseText: `export const A = 1\n`,
			lotText: `import { K } from './missing.ts'\nexport const A = 1\nexport const = \n`,
			expected: { additive: false, reason: 'syntax' },
		},
		'37-1: an added export type from a file that resolves nowhere → additive (erased)': {
			baseText: `export const A = 1\n`,
			lotText: `export const A = 1\nexport type { Shape } from './missing.ts'\n`,
			expected: { additive: true },
		},
		'37-2: an added import with an inline type specifier of a file that resolves nowhere → additive (erased)':
			{
				baseText: `export const A = 1\n`,
				lotText: `import { type Shape } from './missing.ts'\n\nexport const A = 1\nexport type Boxed = Shape[]\n`,
				expected: { additive: true },
			},
		'31: two equal base expression statements, one kept in the lot → not, changed (multiset)': {
			baseText: `export const KINDS: string[] = []\nKINDS.push('a')\nKINDS.push('a')\n`,
			lotText: `export const KINDS: string[] = []\nKINDS.push('a')\n`,
			expected: { additive: false, reason: 'changed' },
		},
	}

	for (const [title, row] of Object.entries(CASES))
		it(title, () => {
			const held = new Set(row.held ?? HELD)

			function verdictOf(): AdditiveChange {
				return isAdditiveChange({
					file: row.file ?? FILE,
					baseText: row.baseText,
					lotText: row.lotText,
					resolves: (path) => held.has(path),
				})
			}

			expect(verdictOf).not.toThrow()
			expect(verdictOf()).toMatchObject(row.expected)
		})

	it('a base text that does not parse → not, syntax, and no base exports named', () => {
		function verdictOf(): AdditiveChange {
			return isAdditiveChange({
				file: FILE,
				baseText: `export const = \n`,
				lotText: `export const A = 1\n`,
				resolves: () => true,
			})
		}

		expect(verdictOf).not.toThrow()
		expect(verdictOf()).toMatchObject({ additive: false, reason: 'syntax' })
		expect(verdictOf()).not.toHaveProperty('baseExports')
	})
})
