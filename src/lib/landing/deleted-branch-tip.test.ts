/**
 * The tip a lot's deleted branch had, from `cards.log`'s removals: the last `removing` line of the lot's branch item
 * whose deletion happened.
 */
import { deletedBranchTipOf } from './deleted-branch-tip.ts'

import { describe, expect, it } from 'vitest'

import type { Removal } from '../events/cards-log.types.ts'

const LOT = '0001-repo-x'
const BRANCH = 'feat/x'
const FIRST_TIP = 'a'.repeat(40)
const LAST_TIP = 'b'.repeat(40)

/** A removal of the lot's branch item at `tip`, its deletion done. */
function deletionOfBranch(params: { id: string; tip: string }): Removal {
	return {
		id: params.id,
		at: '2026-11-18T10:00:00.000Z',
		lot: LOT,
		item: 'branch',
		path: '/ws/repo',
		branch: BRANCH,
		tip: params.tip,
		records: null,
		by: 'lot-prune',
		outcome: 'deleted',
		trashed: null,
		reason: null,
	}
}

const FIRST = deletionOfBranch({ id: 'rm-1', tip: FIRST_TIP })
const LAST = deletionOfBranch({ id: 'rm-2', tip: LAST_TIP })

type TipRow = { title: string; removals: Removal[]; tip: string | undefined }

const TIP_ROWS: TipRow[] = [
	{ title: 'one deletion → its tip', removals: [FIRST], tip: FIRST_TIP },
	{ title: 'two deletions → the last one', removals: [FIRST, LAST], tip: LAST_TIP },
	{
		title: 'a later removal git refused → the tip of the deletion before it',
		removals: [FIRST, { ...LAST, outcome: 'kept', reason: 'git refused' }],
		tip: FIRST_TIP,
	},
	{
		title: 'a removal with no outcome line → undefined',
		removals: [{ ...FIRST, outcome: 'unknown' }],
		tip: undefined,
	},
	{
		title: "another lot's deletion → undefined",
		removals: [{ ...FIRST, lot: '0002-repo-y' }],
		tip: undefined,
	},
	{
		title: 'a deletion of another branch of the lot → undefined',
		removals: [{ ...FIRST, branch: 'feat/x-round-1' }],
		tip: undefined,
	},
	{
		title: "a throwaway's removal naming the branch → undefined",
		removals: [{ ...FIRST, item: 'throwaway' }],
		tip: undefined,
	},
	{ title: 'no removal → undefined', removals: [], tip: undefined },
]

describe('deletedBranchTipOf', () => {
	it.each(TIP_ROWS)('`deletedBranchTipOf` $title', ({ removals, tip }) => {
		expect(deletedBranchTipOf({ removals, lot: LOT, branch: BRANCH })).toBe(tip)
	})
})
