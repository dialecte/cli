import { acceptedOnlyHelpersOf } from './route-notes.ts'

import { describe, expect, it } from 'vitest'

import type { ChangedTestFile } from './route-notes.types.ts'

const ROOT = '/nonexistent/package'
const HELPER = 'test/extra.ts'
const DATA_HELPER = 'test/extra.json'
const FILE_A = 'src/a.test.ts'
const FILE_B = 'src/b.test.ts'

type Row = {
	title: string
	unfrozen: string[]
	files: ChangedTestFile[]
	/** The test code each test file depends on. */
	dependencies: Record<string, string[]>
	expected: string[]
}

const ROWS: Row[] = [
	{
		title: 'a code helper unfrozen, its one changed dependent cases all accepted -> named',
		unfrozen: [HELPER],
		files: [{ file: FILE_A, kinds: ['accepted', 'accepted'] }],
		dependencies: { [FILE_A]: [HELPER] },
		expected: [HELPER],
	},
	{
		title: "a code helper unfrozen, its dependent's cases unchanged and accepted -> named",
		unfrozen: [HELPER],
		files: [{ file: FILE_A, kinds: ['unchanged', 'accepted'] }],
		dependencies: { [FILE_A]: [HELPER] },
		expected: [HELPER],
	},
	{
		title: 'two dependents, one holding a red case -> not named',
		unfrozen: [HELPER],
		files: [
			{ file: FILE_A, kinds: ['accepted'] },
			{ file: FILE_B, kinds: ['red', 'unchanged'] },
		],
		dependencies: { [FILE_A]: [HELPER], [FILE_B]: [HELPER] },
		expected: [],
	},
	{
		title: 'a data helper (a .json fixture) -> not named',
		unfrozen: [DATA_HELPER],
		files: [{ file: FILE_A, kinds: ['accepted'] }],
		dependencies: { [FILE_A]: [DATA_HELPER] },
		expected: [],
	},
	{
		title: 'a dependent outside the run (kinds outside) -> not named',
		unfrozen: [HELPER],
		files: [
			{ file: FILE_A, kinds: ['accepted'] },
			{ file: FILE_B, kinds: ['outside'] },
		],
		dependencies: { [FILE_A]: [HELPER], [FILE_B]: [HELPER] },
		expected: [],
	},
	{
		title: 'the helper frozen (not in unfrozen) -> not named',
		unfrozen: [],
		files: [{ file: FILE_A, kinds: ['accepted'] }],
		dependencies: { [FILE_A]: [HELPER] },
		expected: [],
	},
	{
		title: 'a dependent file refused whole (kinds refused) -> not named',
		unfrozen: [HELPER],
		files: [{ file: FILE_A, kinds: ['refused'] }],
		dependencies: { [FILE_A]: [HELPER] },
		expected: [],
	},
	{
		title: 'a dependent file with no case (kinds empty) -> not named',
		unfrozen: [HELPER],
		files: [{ file: FILE_A, kinds: [] }],
		dependencies: { [FILE_A]: [HELPER] },
		expected: [],
	},
	{
		title: 'a helper no changed file depends on -> not named',
		unfrozen: [HELPER],
		files: [{ file: FILE_A, kinds: ['accepted'] }],
		dependencies: { [FILE_A]: [] },
		expected: [],
	},
	{
		title: 'a dependent file holding a kept case beside an accepted one -> not named',
		unfrozen: [HELPER],
		files: [{ file: FILE_A, kinds: ['accepted', 'kept'] }],
		dependencies: { [FILE_A]: [HELPER] },
		expected: [],
	},
	{
		title:
			'two helpers unfrozen, only the second one depended on by accepted cases -> only it, in unfrozen order',
		unfrozen: ['test/first.ts', 'test/second.ts', 'test/third.ts'],
		files: [
			{ file: FILE_A, kinds: ['accepted'] },
			{ file: FILE_B, kinds: ['red'] },
		],
		dependencies: {
			[FILE_A]: ['test/third.ts', 'test/second.ts'],
			[FILE_B]: ['test/first.ts'],
		},
		expected: ['test/second.ts', 'test/third.ts'],
	},
	{
		title: 'a test file listed among the unfrozen -> not named',
		unfrozen: [FILE_B],
		files: [{ file: FILE_A, kinds: ['accepted'] }],
		dependencies: { [FILE_A]: [FILE_B] },
		expected: [],
	},
]

describe('acceptedOnlyHelpersOf', () => {
	it.each(ROWS)('$title', (row) => {
		const named = acceptedOnlyHelpersOf({
			root: ROOT,
			unfrozen: row.unfrozen,
			files: row.files,
			dependenciesOf: (file) => row.dependencies[file] ?? [],
		})

		expect(named).toEqual(row.expected)
	})
})
