import { caseLineOf } from '../../../test/tdd-receipt.ts'
import { acceptedOnlyHelperLinesOf } from './route-notes.ts'

import { describe, expect, it } from 'vitest'

import type { CaseStatusLine } from './tdd.types.ts'

const HELPER = 'test/extra.ts'
const OTHER_HELPER = 'test/other.ts'
const FILE = 'src/a.test.ts'

/** The note a case line of a file depending on `test/extra.ts` shows. */
const HELPER_NOTE =
	'helper test/extra.ts: only accepted or unchanged cases depend on it, and those freeze data, never a code helper: tdd green and the gate refuse on it until it is frozen; move its code into the test file (or put it back as the base holds it), or in a running test-writer station run dialecte lot revised test/extra.ts "<reason>", then dialecte tdd red with no file named'

/** The note a case line of a file depending on `test/other.ts` shows. */
const OTHER_HELPER_NOTE =
	'helper test/other.ts: only accepted or unchanged cases depend on it, and those freeze data, never a code helper: tdd green and the gate refuse on it until it is frozen; move its code into the test file (or put it back as the base holds it), or in a running test-writer station run dialecte lot revised test/other.ts "<reason>", then dialecte tdd red with no file named'

/** An accepted case line of the file, with the notes a row gives it. */
function acceptedLineOf(params: { name: string; notes?: string[] }): CaseStatusLine {
	return caseLineOf({ file: FILE, name: params.name, status: 'accepted', notes: params.notes })
}

type Row = {
	title: string
	cases: CaseStatusLine[]
	unfrozen: string[]
	expected: string[]
}

const ROWS: Row[] = [
	{
		title: "three accepted case lines noting one helper -> one line, the note's text",
		cases: [
			acceptedLineOf({ name: 'one', notes: [HELPER_NOTE] }),
			acceptedLineOf({ name: 'two', notes: [HELPER_NOTE] }),
			acceptedLineOf({ name: 'three', notes: [HELPER_NOTE] }),
		],
		unfrozen: [HELPER],
		expected: [HELPER_NOTE],
	},
	{
		title: 'two helpers unfrozen, noted on different lines -> one line each, in unfrozen order',
		cases: [
			acceptedLineOf({ name: 'one', notes: [OTHER_HELPER_NOTE] }),
			acceptedLineOf({ name: 'two', notes: [HELPER_NOTE] }),
		],
		unfrozen: [HELPER, OTHER_HELPER],
		expected: [HELPER_NOTE, OTHER_HELPER_NOTE],
	},
	{
		title: 'an unfrozen helper no case line notes -> no line',
		cases: [acceptedLineOf({ name: 'one' }), acceptedLineOf({ name: 'two', notes: ['a note'] })],
		unfrozen: [HELPER],
		expected: [],
	},
	{
		title: 'a helper noted but no longer unfrozen -> no line',
		cases: [acceptedLineOf({ name: 'one', notes: [HELPER_NOTE] })],
		unfrozen: [],
		expected: [],
	},
]

describe('acceptedOnlyHelperLinesOf', () => {
	it.each(ROWS)('$title', (row) => {
		const lines = acceptedOnlyHelperLinesOf({ cases: row.cases, unfrozen: row.unfrozen })

		expect(lines).toEqual(row.expected)
	})
})
