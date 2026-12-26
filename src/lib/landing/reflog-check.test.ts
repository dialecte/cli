/** `reflogUnlistedOf`: the entries of a reflog file that git's listing of it lacks. */
import { reflogUnlistedOf } from './reflog-check.ts'

import { describe, expect, it } from 'vitest'

const FIRST_ID = 'a'.repeat(40)
const SECOND_ID = 'b'.repeat(40)
const NULL_ID = '0'.repeat(40)
const LONG_FIRST_ID = 'a'.repeat(64)
const LONG_SECOND_ID = 'b'.repeat(64)
const LONG_NULL_ID = '0'.repeat(64)

/** One reflog line, as git writes it. */
function lineOf(params: { old: string; next: string }): string {
	return `${params.old} ${params.next} s <s@example.com> 1 +0000\tcommit: x\n`
}

const FIRST = lineOf({ old: NULL_ID, next: FIRST_ID })
const SECOND = lineOf({ old: FIRST_ID, next: SECOND_ID })

type ReflogRow = { title: string; text: string; listed: string[]; expected: number | undefined }

const ROWS: ReflogRow[] = [
	{
		title: 'every new id listed -> none',
		text: FIRST + SECOND,
		listed: [SECOND_ID, FIRST_ID],
		expected: undefined,
	},
	{ title: 'an empty text -> none', text: '', listed: [], expected: undefined },
	{
		title: 'a line cut at 50 characters -> one',
		text: `${FIRST}${SECOND.slice(0, 50)}\n`,
		listed: [FIRST_ID],
		expected: 1,
	},
	{ title: 'a line of garbage -> one', text: `garbage\n${FIRST}`, listed: [FIRST_ID], expected: 1 },
	{
		title: 'a new id git did not list -> one',
		text: FIRST + SECOND,
		listed: [FIRST_ID],
		expected: 1,
	},
	{
		title: 'a line of garbage and a new id git did not list -> two',
		text: `garbage\n${FIRST}${SECOND}`,
		listed: [FIRST_ID],
		expected: 2,
	},
	{
		title: 'the null new id, a rename in a HEAD reflog -> none',
		text: FIRST + lineOf({ old: FIRST_ID, next: NULL_ID }),
		listed: [FIRST_ID],
		expected: undefined,
	},
	{
		title: '64-character ids, all listed -> none',
		text:
			lineOf({ old: LONG_NULL_ID, next: LONG_FIRST_ID }) +
			lineOf({ old: LONG_FIRST_ID, next: LONG_SECOND_ID }) +
			lineOf({ old: LONG_SECOND_ID, next: LONG_NULL_ID }),
		listed: [LONG_SECOND_ID, LONG_FIRST_ID],
		expected: undefined,
	},
]

describe('reflogUnlistedOf', () => {
	it.each(ROWS)('$title', ({ text, listed, expected }) => {
		expect(reflogUnlistedOf({ text, listed })).toBe(expected)
	})
})
