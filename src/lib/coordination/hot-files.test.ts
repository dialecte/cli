/** The pure parts of the hot-file owners: the entries of a table for some paths, and the reason of an unreadable table. */
import { ConfigRefusal } from '../config/config-refusal.ts'
import { hotEntriesOf, unreadableReasonOf } from './hot-files.ts'

import { describe, expect, it } from 'vitest'

import type { HotFileEntry, HotFileTable } from './forecast.types.ts'

type EntriesCase = {
	name: string
	paths: string[]
	table: HotFileTable
	expected: { entries: HotFileEntry[]; more: number }
}

const TWELVE_PATHS = Array.from(
	{ length: 12 },
	(_, index) => `src/gen/file-${String(index).padStart(2, '0')}.ts`,
)

const ENTRY_CASES: readonly EntriesCase[] = [
	{
		name: 'a literal key and the path it names -> one entry',
		paths: ['src/a.ts'],
		table: { 'src/a.ts': { owner: 'E' } },
		expected: { entries: [{ path: 'src/a.ts', glob: 'src/a.ts', owner: 'E' }], more: 0 },
	},
	{
		name: 'a ** key and a path under it, the entry with a side -> the side is copied',
		paths: ['src/lib/host/x.ts'],
		table: { 'src/lib/host/**': { owner: 'O', side: 'read' } },
		expected: {
			entries: [{ path: 'src/lib/host/x.ts', glob: 'src/lib/host/**', owner: 'O', side: 'read' }],
			more: 0,
		},
	},
	{
		name: 'a * key and a path two folders deeper -> no entry, * does not cross a slash',
		paths: ['src/lib/x/y.ts'],
		table: { 'src/lib/*.ts': { owner: 'E' } },
		expected: { entries: [], more: 0 },
	},
	{
		name: 'a folder key and a path inside it -> no entry, a key is matched as written',
		paths: ['src/lib/store/x.ts'],
		table: { 'src/lib/store': { owner: 'E' } },
		expected: { entries: [], more: 0 },
	},
	{
		name: 'two keys matching one path -> one entry per key, in table order',
		paths: ['src/a.ts'],
		table: { 'src/a.ts': { owner: 'E' }, 'src/*.ts': { owner: 'Q' } },
		expected: {
			entries: [
				{ path: 'src/a.ts', glob: 'src/a.ts', owner: 'E' },
				{ path: 'src/a.ts', glob: 'src/*.ts', owner: 'Q' },
			],
			more: 0,
		},
	},
	{
		name: 'two paths, both listed -> the entries follow the order of the paths',
		paths: ['src/b.ts', 'src/a.ts'],
		table: { 'src/a.ts': { owner: 'E' }, 'src/b.ts': { owner: 'Q' } },
		expected: {
			entries: [
				{ path: 'src/b.ts', glob: 'src/b.ts', owner: 'Q' },
				{ path: 'src/a.ts', glob: 'src/a.ts', owner: 'E' },
			],
			more: 0,
		},
	},
	{
		name: '12 matching paths -> 10 entries kept, the 2 others counted',
		paths: TWELVE_PATHS,
		table: { 'src/gen/**': { owner: 'E' } },
		expected: {
			entries: TWELVE_PATHS.slice(0, 10).map((path) => ({ path, glob: 'src/gen/**', owner: 'E' })),
			more: 2,
		},
	},
]

describe('the hot entries of a table', () => {
	for (const each of ENTRY_CASES) {
		it(each.name, () => {
			expect(hotEntriesOf({ paths: each.paths, table: each.table })).toEqual(each.expected)
		})
	}
})

type ReasonCase = { name: string; error: unknown; expected: string }

const REASON_CASES: readonly ReasonCase[] = [
	{
		name: 'a refusal of one finding -> the prefix and the finding',
		error: new ConfigRefusal([{ file: '/p', line: 2, key: 'schema', problem: 'x' }]),
		expected: 'hot-file owners cannot be read: /p:2: schema: x',
	},
	{
		name: 'a refusal of three findings -> the first finding and the count of the others',
		error: new ConfigRefusal([
			{ file: '/p', line: 2, key: 'schema', problem: 'x' },
			{ file: '/p', line: 3, key: 'a', problem: 'y' },
			{ file: '/p', line: 4, key: 'b', problem: 'z' },
		]),
		expected: 'hot-file owners cannot be read: /p:2: schema: x (and 2 more)',
	},
	{
		name: 'another error -> the first line of its message',
		error: new Error('first\nsecond'),
		expected: 'hot-file owners cannot be read: first',
	},
]

describe('the reason of an unreadable table', () => {
	for (const each of REASON_CASES) {
		it(each.name, () => {
			expect(unreadableReasonOf({ error: each.error })).toBe(each.expected)
		})
	}
})
