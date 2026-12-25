/** `entryOf`: the commit entry a path belongs to, read on the entry's paths (`isInsideEntry`), with no fallback. */
import { entryOf } from './brief-scope.ts'

import { describe, expect, it } from 'vitest'

type EntryOfRow = {
	title: string
	path: string
	/** The entry index, or undefined when no entry holds the path. */
	entry: number | undefined
}

const LOTS = [
	{ paths: ['src/a.ts', 'src/b.ts'], message: 'feat(a): the first effect' },
	{ paths: ['src/lib/'], message: 'feat(lib): the second effect' },
	{ paths: ['doc/guide', 'changes/x.md'], message: 'docs(x): the third effect' },
]

const ENTRY_OF_ROWS: EntryOfRow[] = [
	{ title: 'a listed file of the first entry -> 0', path: 'src/a.ts', entry: 0 },
	{ title: 'the second listed file of the first entry -> 0', path: 'src/b.ts', entry: 0 },
	{ title: 'a file below a folder entry written with / -> 1', path: 'src/lib/x.ts', entry: 1 },
	{ title: 'a file deep below a folder entry -> 1', path: 'src/lib/deep/y.ts', entry: 1 },
	{
		title: 'a file below a folder entry written without / -> 2',
		path: 'doc/guide/intro.md',
		entry: 2,
	},
	{ title: 'a listed file of the last entry -> 2', path: 'changes/x.md', entry: 2 },
	{
		title: 'a path no entry holds -> undefined, not the last entry',
		path: 'src/c.ts',
		entry: undefined,
	},
	{
		title: 'a sibling whose name starts like a folder entry -> undefined',
		path: 'src/lib-other/z.ts',
		entry: undefined,
	},
	{
		title: 'a file named like a listed file plus a suffix -> undefined',
		path: 'src/a.ts.bak',
		entry: undefined,
	},
	{ title: 'a folder holding a listed file -> undefined', path: 'src', entry: undefined },
]

describe('entryOf: the entry whose paths hold the path, else undefined', () => {
	it.each(ENTRY_OF_ROWS)('$title', ({ path, entry }) => {
		expect(entryOf({ lots: LOTS, path })).toBe(entry)
	})

	it('a commit list with no entry -> undefined', () => {
		expect(entryOf({ lots: [], path: 'src/a.ts' })).toBeUndefined()
	})
})
