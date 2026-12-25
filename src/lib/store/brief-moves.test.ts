/**
 * `ownersOf` (SCE-1 D3): the committed paths each existing commit entry owns, read as past verdicts read them - the
 * entry that names a path, and the last existing entry for a committed path no entry names; an appended entry owns
 * nothing.
 */
import { ownersOf } from './brief-moves.ts'

import { describe, expect, it } from 'vitest'

import type { EntryOwners } from './brief-moves.types.ts'
import type { BriefLot } from './brief.types.ts'

const FIRST = 'src/a.ts'
const SECOND = 'src/b.ts'
const THIRD = 'src/c.ts'
const LOOSE = 'changes/loose.md'
const THREE: BriefLot[] = [
	{ paths: [FIRST], message: 'feat(a): the first effect' },
	{ paths: [SECOND], message: 'feat(b): the second effect' },
	{ paths: [THIRD], message: 'feat(c): the third effect' },
]
const FOLDER: BriefLot[] = [
	{ paths: [FIRST], message: 'feat(a): the first effect' },
	{ paths: ['src/b/'], message: 'feat(b): the folder effect' },
]

type OwnersRow = { title: string; lots: BriefLot[]; committed: string[]; owners: EntryOwners }

const OWNERS_ROWS: OwnersRow[] = [
	{
		title: 'a committed path an entry names -> owned by that entry, the others own nothing',
		lots: THREE,
		committed: [SECOND],
		owners: [[], [SECOND], []],
	},
	{
		title: 'a committed path in no entry -> owned by the last existing entry',
		lots: THREE,
		committed: [FIRST, LOOSE],
		owners: [[FIRST], [], [LOOSE]],
	},
	{
		title:
			'a committed path in no entry beside the last entry own path -> both owned by the last entry',
		lots: THREE,
		committed: [THIRD, LOOSE],
		owners: [[], [], [THIRD, LOOSE]],
	},
	{
		title: 'a committed file below a folder entry -> owned by the folder entry',
		lots: FOLDER,
		committed: ['src/b/deep.ts'],
		owners: [[], ['src/b/deep.ts']],
	},
	{
		title: 'nothing committed -> one empty list per existing entry',
		lots: THREE,
		committed: [],
		owners: [[], [], []],
	},
	{
		title:
			'a committed path in no stored entry, which a new brief would append an entry for -> still the last existing entry, no owner past the stored list',
		lots: THREE,
		committed: [SECOND, LOOSE],
		owners: [[], [SECOND], [LOOSE]],
	},
]

describe('ownersOf', () => {
	it.each(OWNERS_ROWS)('$title', function ownersRow({ lots, committed, owners }) {
		expect(ownersOf({ lots, committed })).toEqual(owners)
	})
})
