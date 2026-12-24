/**
 * `coveringRevisionOf`: the `revised` file or glob entry that covers a case whose test code changed since its red,
 * by naming the case's test file or one of the changed test-code files it depends on (design RDB-1a D2, row 1.1).
 * An exact `<file>::<name>` entry is `findCaseEntry`'s, never this function's.
 */
import { SUM_CASE_ID, SUM_TEST_FILE, HELPER_FILE } from '../../../test/red-b-lot.constants.ts'
import { coveringRevisionOf } from './lot-declaration.ts'

import { describe, expect, it } from 'vitest'

import type { LotCaseEntry, TestCaseId } from './tdd.types.ts'

const TEST_CASE: TestCaseId = { file: SUM_TEST_FILE, name: 'sum > adds two numbers', project: '' }
const REASON = 'the helper held the wrong total'

function entryOf(path: string): LotCaseEntry {
	return { case: path, reason: REASON }
}

type Row = {
	row: string
	entries: string[]
	changedTestCode: string[]
	covering: string | undefined
}

const ROWS: Row[] = [
	{
		row: 'an entry on the test file',
		entries: [SUM_TEST_FILE],
		changedTestCode: [HELPER_FILE],
		covering: SUM_TEST_FILE,
	},
	{
		row: 'an entry on the changed helper',
		entries: [HELPER_FILE],
		changedTestCode: [HELPER_FILE],
		covering: HELPER_FILE,
	},
	{
		row: 'a glob over the changed helper',
		entries: ['test/*.ts'],
		changedTestCode: [HELPER_FILE],
		covering: 'test/*.ts',
	},
	{
		row: 'an entry on a file that did not change',
		entries: ['test/other.ts'],
		changedTestCode: [HELPER_FILE],
		covering: undefined,
	},
	{ row: 'no entry', entries: [], changedTestCode: [HELPER_FILE], covering: undefined },
	{
		row: 'an entry on the test file, no changed helper',
		entries: [SUM_TEST_FILE],
		changedTestCode: [],
		covering: SUM_TEST_FILE,
	},
	{
		row: 'an exact entry naming the case (findCaseEntry finds it, not this function)',
		entries: [SUM_CASE_ID],
		changedTestCode: [HELPER_FILE],
		covering: undefined,
	},
	{
		row: 'an unrelated entry first, then the helper entry',
		entries: ['test/other.ts', HELPER_FILE],
		changedTestCode: [HELPER_FILE],
		covering: HELPER_FILE,
	},
]

describe('coveringRevisionOf: the file or glob entry that covers a case whose test code changed', () => {
	it.each(ROWS)('1.1 $row', ({ entries, changedTestCode, covering }) => {
		expect(
			coveringRevisionOf({
				revisions: entries.map(entryOf),
				testCase: TEST_CASE,
				changedTestCode,
			})?.case,
		).toBe(covering)
	})
})
