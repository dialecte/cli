/** The commit list of `checkBriefFields`: each path of a brief's lots belongs to one entry (literal paths only). */
import { briefWith } from '../../../test/brief-workspace.ts'
import { checkBriefFields } from './brief.ts'

import { describe, expect, it } from 'vitest'

type OverlapRow = {
	title: string
	lots: Array<{ paths: string[]; message: string }>
	scope: string[]
	/** The refusals, whole and in order. */
	refused: Array<{ field: string; rule: 'lots-overlap'; detail: string }>
}

const FIRST = 'feat(a): the first effect'
const SECOND = 'feat(b): the second effect'
const THIRD = 'feat(c): the third effect'

const OVERLAP_ROWS: OverlapRow[] = [
	{
		title:
			'two lots, one path in both -> one refusal on lots[1].paths naming both entries and the path',
		lots: [
			{ paths: ['src/a.ts', 'src/shared.ts'], message: FIRST },
			{ paths: ['src/shared.ts', 'src/b.ts'], message: SECOND },
		],
		scope: ['src/a.ts', 'src/shared.ts', 'src/b.ts'],
		refused: [
			{
				field: 'lots[1].paths',
				rule: 'lots-overlap',
				detail: 'src/shared.ts is in lots[0] and lots[1]: a path belongs to one commit',
			},
		],
	},
	{
		title:
			'a folder entry and a file below it in another lot -> refused, naming the file and both entries',
		lots: [
			{ paths: ['src/lib/'], message: FIRST },
			{ paths: ['src/lib/x.ts'], message: SECOND },
		],
		scope: ['src/lib/'],
		refused: [
			{
				field: 'lots[1].paths',
				rule: 'lots-overlap',
				detail: 'src/lib/x.ts is in lots[0] and lots[1]: a path belongs to one commit',
			},
		],
	},
	{
		title: 'the same with the lots swapped -> refused, the file naming lots[0] and lots[1]',
		lots: [
			{ paths: ['src/lib/x.ts'], message: SECOND },
			{ paths: ['src/lib/'], message: FIRST },
		],
		scope: ['src/lib/'],
		refused: [
			{
				field: 'lots[1].paths',
				rule: 'lots-overlap',
				detail: 'src/lib/x.ts is in lots[0] and lots[1]: a path belongs to one commit',
			},
		],
	},
	{
		title: 'two lots, disjoint files -> no refusal',
		lots: [
			{ paths: ['src/a.ts'], message: FIRST },
			{ paths: ['src/b.ts'], message: SECOND },
		],
		scope: ['src/a.ts', 'src/b.ts'],
		refused: [],
	},
	{
		title: 'a one-lot list -> no refusal',
		lots: [{ paths: ['src/lib/', 'src/lib/x.ts'], message: FIRST }],
		scope: ['src/lib/'],
		refused: [],
	},
	{
		title:
			'three lots, the third sharing a file with the second only -> one refusal naming lots[1] and lots[2]',
		lots: [
			{ paths: ['src/a.ts'], message: FIRST },
			{ paths: ['src/b.ts', 'src/shared.ts'], message: SECOND },
			{ paths: ['src/shared.ts', 'src/c.ts'], message: THIRD },
		],
		scope: ['src/a.ts', 'src/b.ts', 'src/shared.ts', 'src/c.ts'],
		refused: [
			{
				field: 'lots[2].paths',
				rule: 'lots-overlap',
				detail: 'src/shared.ts is in lots[1] and lots[2]: a path belongs to one commit',
			},
		],
	},
	{
		title: 'a third lot holding a file of each earlier lot -> one refusal per path, in path order',
		lots: [
			{ paths: ['src/x.ts'], message: FIRST },
			{ paths: ['src/y.ts'], message: SECOND },
			{ paths: ['src/x.ts', 'src/y.ts'], message: THIRD },
		],
		scope: ['src/x.ts', 'src/y.ts'],
		refused: [
			{
				field: 'lots[2].paths',
				rule: 'lots-overlap',
				detail: 'src/x.ts is in lots[0] and lots[2]: a path belongs to one commit',
			},
			{
				field: 'lots[2].paths',
				rule: 'lots-overlap',
				detail: 'src/y.ts is in lots[1] and lots[2]: a path belongs to one commit',
			},
		],
	},
	{
		title: 'a folder holding a file of each earlier lot -> one refusal naming the first of them',
		lots: [
			{ paths: ['src/lib/x.ts'], message: FIRST },
			{ paths: ['src/lib/y.ts'], message: SECOND },
			{ paths: ['src/lib/'], message: THIRD },
		],
		scope: ['src/lib/'],
		refused: [
			{
				field: 'lots[2].paths',
				rule: 'lots-overlap',
				detail: 'src/lib/x.ts is in lots[0] and lots[2]: a path belongs to one commit',
			},
		],
	},
	{
		title: 'two folders that do not nest (a shared name prefix) -> no refusal',
		lots: [
			{ paths: ['src/lib/'], message: FIRST },
			{ paths: ['src/lib-other/'], message: SECOND },
		],
		scope: ['src/lib/', 'src/lib-other/'],
		refused: [],
	},
]

describe('checkBriefFields: the commit list names each path once', () => {
	it.each(OVERLAP_ROWS)('$title', ({ lots, scope, refused }) => {
		const result = checkBriefFields({ value: briefWith({ lots, scope }), rules: 'start' })

		expect({ refused: result.refused, accepted: result.brief !== undefined }).toEqual({
			refused,
			accepted: refused.length === 0,
		})
	})
})
