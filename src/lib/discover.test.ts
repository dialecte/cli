import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { discoverMethods, parseIntentText } from './discover.ts'

import { describe, expect, it } from 'vitest'

const GLOBALS_DECLARATION = `interface Array<T> { length: number; [n: number]: T }
interface Boolean {}
interface Function {}
interface CallableFunction {}
interface NewableFunction {}
interface IArguments {}
interface Number { toFixed(digits?: number): string }
interface Object {}
interface RegExp {}
interface String { charAt(pos: number): string }
interface Symbol { toString(): string }
interface BigInt { toString(): string }
`

const TSCONFIG = JSON.stringify({
	compilerOptions: {
		strict: true,
		noLib: true,
		allowImportingTsExtensions: true,
		module: 'esnext',
		moduleResolution: 'bundler',
		target: 'es2022',
		types: [],
	},
})

const ENTRY_SOURCE = `import type { Query } from '../../../api.ts'
declare const q: Query
export { q }
`

describe('parseIntentText', () => {
	const testCases = {
		'comma-separated phrases → one intent each, trimmed': {
			text: 'read a subtree, walk children recursively ',
			expected: ['read a subtree', 'walk children recursively'],
		},
		'a phrase wrapped on the next line → kept whole': {
			text: 'read a subtree in document\n order, walk children',
			expected: ['read a subtree in document order', 'walk children'],
		},
		'commas inside parentheses → part of the phrase': {
			text: 'state of an LNode or signal (locked, mapped, connected), number a taken name (_1, _2)',
			expected: [
				'state of an LNode or signal (locked, mapped, connected)',
				'number a taken name (_1, _2)',
			],
		},
		'the tag followed by more description → the description is not an intent': {
			text: 'count what a document is made of\n\n`findDescendants` answers with the records',
			expected: ['count what a document is made of'],
		},
	}

	for (const [title, testCase] of Object.entries(testCases)) {
		it(title, () => {
			expect(parseIntentText(testCase.text)).toEqual(testCase.expected)
		})
	}
})

describe('discoverMethods member walk', () => {
	const testCases = {
		'a literal union member → not walked': {
			apiSource: `/// <reference path="./globals.d.ts" />
export interface Query {
	run(): void
	readonly kind: 'query' | 'transaction'
}
`,
			absentPrefixes: ['q.kind.'],
			presentPaths: ['q.run'],
		},
		'a numeric literal union member → not walked': {
			apiSource: `/// <reference path="./globals.d.ts" />
export interface Query {
	run(): void
	readonly count: 1 | 2
}
`,
			absentPrefixes: ['q.count.'],
			presentPaths: ['q.run'],
		},
		'a branded string member → not walked': {
			apiSource: `/// <reference path="./globals.d.ts" />
export interface Query {
	run(): void
	readonly id: string & { readonly __brand: 'id' }
}
`,
			absentPrefixes: ['q.id.'],
			presentPaths: ['q.run'],
		},
		'numeric and string enum members → not walked': {
			apiSource: `/// <reference path="./globals.d.ts" />
export enum Kind { A, B }
export enum Name { A = 'a', B = 'b' }
export interface Query {
	run(): void
	readonly kind: Kind
	readonly name: Name
}
`,
			absentPrefixes: ['q.kind.', 'q.name.'],
			presentPaths: ['q.run'],
		},
		'a bigint literal union member → not walked': {
			apiSource: `/// <reference path="./globals.d.ts" />
export interface Query {
	run(): void
	readonly big: 1n | 2n
}
`,
			absentPrefixes: ['q.big.'],
			presentPaths: ['q.run'],
		},
		'string, boolean and number members → not walked': {
			apiSource: `/// <reference path="./globals.d.ts" />
export interface Query {
	run(): void
	readonly name: string
	readonly flag: boolean
	readonly size: number
}
`,
			absentPrefixes: ['q.name.', 'q.flag.', 'q.size.'],
			presentPaths: ['q.run'],
		},
		'an object member → its method is listed': {
			apiSource: `/// <reference path="./globals.d.ts" />
export interface Query {
	run(): void
	readonly group: { readonly run: () => void }
}
`,
			absentPrefixes: [],
			presentPaths: ['q.run', 'q.group.run'],
		},
		'a union of objects member → its shared method is listed': {
			apiSource: `/// <reference path="./globals.d.ts" />
export interface Query {
	run(): void
	readonly either: { readonly run: () => void } | { readonly run: () => number; readonly extra: string }
}
`,
			absentPrefixes: [],
			presentPaths: ['q.run', 'q.either.run'],
		},
		'optional, undefined and null members → not walked': {
			apiSource: `/// <reference path="./globals.d.ts" />
export interface Query {
	run(): void
	readonly label?: string
	readonly mode: 'a' | undefined
	readonly other: 'a' | null
}
`,
			absentPrefixes: ['q.label.', 'q.mode.', 'q.other.'],
			presentPaths: ['q.run'],
		},
	}

	for (const [title, testCase] of Object.entries(testCases)) {
		it(title, () => {
			const paths = discoverInPackage({ apiSource: testCase.apiSource })
			for (const present of testCase.presentPaths) expect(paths).toContain(present)
			for (const prefix of testCase.absentPrefixes) {
				expect(paths.filter((path) => path.startsWith(prefix))).toEqual([])
			}
		})
	}
})

function discoverInPackage(params: { apiSource: string }): string[] {
	const root = mkdtempSync(join(tmpdir(), 'discover-walk-'))
	try {
		writeFileSync(join(root, 'tsconfig.json'), TSCONFIG)
		writeFileSync(join(root, 'globals.d.ts'), GLOBALS_DECLARATION)
		writeFileSync(join(root, 'api.ts'), params.apiSource)
		mkdirSync(join(root, 'node_modules'), { recursive: true })
		return discoverMethods({
			entrySource: ENTRY_SOURCE,
			tsconfig: 'tsconfig.json',
			root,
			maxDepth: 2,
		}).map((entry) => entry.path)
	} finally {
		rmSync(root, { recursive: true, force: true })
	}
}
