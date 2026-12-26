/** `deletionOf`: the one answer a removal is decided on, from what it would lose and what the landing carries. */
import { deletionOf } from './deletion-decision.ts'

import { describe, expect, it } from 'vitest'

import type { Deletion, LandedChangesRead } from './deletion-decision.types.ts'
import type { LostCommit, LostUnread, LostWorkRead } from './lost-work.types.ts'

const FIRST_ID = 'a'.repeat(40)
const SECOND_ID = 'b'.repeat(40)

const FIRST: LostCommit = { commit: FIRST_ID, why: 'dropped' }
const SECOND: LostCommit = { commit: SECOND_ID, why: 'detached' }

const ROUTES = { again: 'dialecte lot prune 0001-x', anyway: 'cd /main && git branch -D feat/x' }

const FAILED: LostUnread = { why: 'could not read the holder refs: git x in /main', kind: 'failed' }
const DAMAGED: LostUnread = { why: 'could not read the reflog of HEAD: /main/x', kind: 'damaged' }
const NAMED: LostUnread = { why: 'could not read the own refs of /tree: git y', kind: 'named' }

const NONE_LANDED: LandedChangesRead = { landed: [] }

type DeletionRow = {
	title: string
	loss: LostWorkRead
	landed: LandedChangesRead
	expected: Deletion
}

const ROWS: DeletionRow[] = [
	{
		title: 'a failed read -> unread, routed to the verb again',
		loss: { unread: FAILED },
		landed: NONE_LANDED,
		expected: {
			unread:
				'could not read the holder refs: git x in /main; once git reads it again: dialecte lot prune 0001-x',
		},
	},
	{
		title: 'a damaged read -> unread, routed to the delete-anyway command',
		loss: { unread: DAMAGED },
		landed: NONE_LANDED,
		expected: {
			unread:
				'could not read the reflog of HEAD: /main/x; git reads it as valid, so a run again refuses again; to delete it anyway: cd /main && git branch -D feat/x',
		},
	},
	{
		title: 'a named read -> unread, its reason alone',
		loss: { unread: NAMED },
		landed: NONE_LANDED,
		expected: { unread: 'could not read the own refs of /tree: git y' },
	},
	{
		title: 'the landed changes unread, commits lost -> unread',
		loss: { lost: [FIRST] },
		landed: { unread: FAILED },
		expected: {
			unread:
				'could not read the holder refs: git x in /main; once git reads it again: dialecte lot prune 0001-x',
		},
	},
	{ title: 'nothing lost -> go', loss: { lost: [] }, landed: NONE_LANDED, expected: { go: true } },
	{
		title: "each lost commit's change landed -> go",
		loss: { lost: [FIRST, SECOND] },
		landed: { landed: [SECOND_ID, FIRST_ID] },
		expected: { go: true },
	},
	{
		title: "one lost commit's change landed -> the other lost",
		loss: { lost: [FIRST, SECOND] },
		landed: { landed: [FIRST_ID] },
		expected: { lost: [SECOND] },
	},
]

describe('deletionOf', () => {
	it.each(ROWS)('$title', ({ loss, landed, expected }) => {
		expect(deletionOf({ loss, landed, routes: ROUTES })).toEqual(expected)
	})
})
