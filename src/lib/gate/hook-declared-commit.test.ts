/** The verdict of `declaredCommitOf`: whole, a declared entry, or a refusal, from the three path lists of a commit. */
import { declaredCommitOf } from './hook-declared-commit.ts'

import { describe, expect, it } from 'vitest'

import type { BriefLot } from '../store/brief.types.ts'
import type { DeclaredCommit } from './hook-declared-commit.types.ts'

type VerdictRow = {
	title: string
	lots: BriefLot[]
	work: string[]
	done: string[]
	left: string[]
	baseKind?: 'fork' | 'head'
	/** Compared as a subset of the verdict: its kind and the fields that matter. */
	verdict: Partial<DeclaredCommit>
}

const A = 'src/a.ts'
const B1 = 'src/b1.ts'
const B2 = 'src/b2.ts'
const C = 'src/c.ts'
const THREE: BriefLot[] = [
	{ paths: [A], message: 'feat(a): the first effect' },
	{ paths: [B1, B2], message: 'feat(b): the second effect' },
	{ paths: [C], message: 'feat(c): the third effect' },
]
const FIVE: BriefLot[] = ['a', 'b', 'c', 'd', 'e'].map((name) => ({
	paths: [`src/${name}.ts`],
	message: `feat(${name}): the ${name} effect`,
}))

const VERDICT_ROWS: VerdictRow[] = [
	{
		title: 'work in all three, left = entries 2 and 3 -> declared index 0 of 3, the first message',
		lots: THREE,
		work: [A, B1, B2, C],
		done: [A],
		left: [B1, B2, C],
		verdict: { kind: 'declared', index: 0, of: 3, message: 'feat(a): the first effect' },
	},
	{
		title:
			'left = entry 3 -> declared index 1 (cumulative: A and B committed, B carries the message)',
		lots: THREE,
		work: [A, B1, B2, C],
		done: [A, B1, B2],
		left: [C],
		verdict: { kind: 'declared', index: 1, of: 3, message: 'feat(b): the second effect' },
	},
	{
		title:
			'a scoped path in no entry, left alone -> it belongs to the last entry: declared index 0',
		lots: THREE,
		work: [A, 'src/new.ts'],
		done: [A],
		left: ['src/new.ts'],
		verdict: { kind: 'declared', index: 0, of: 3 },
	},
	{
		title: 'half of entry 2 file staged (path in done and in left) -> refused split, entry 1',
		lots: THREE,
		work: [A, B1, B2, C],
		done: [A, B1, B2],
		left: [B1, C],
		verdict: { kind: 'refused', reason: 'split', entry: 1 },
	},
	{
		title: 'left holds one of entry 2 two work paths -> refused split, naming the left path',
		lots: THREE,
		work: [A, B1, B2, C],
		done: [A, B1],
		left: [B2, C],
		verdict: { kind: 'refused', reason: 'split', entry: 1, paths: [B2] },
	},
	{
		title: 'entry 2 left, entry 3 committed -> refused order',
		lots: THREE,
		work: [A, B1, B2, C],
		done: [A, C],
		left: [B1, B2],
		verdict: { kind: 'refused', reason: 'order', entry: 1, paths: [B1, B2] },
	},
	{
		title: 'every touching entry left -> refused empty',
		lots: THREE,
		work: [A, B1, B2, C],
		done: [],
		left: [A, B1, B2, C],
		verdict: { kind: 'refused', reason: 'empty', entry: 0, paths: [A, B1, B2, C] },
	},
	{
		title: 'a one-lot list, a partial commit leaving one path -> refused split',
		lots: [{ paths: [A, B1], message: 'feat(a): the only effect' }],
		work: [A, B1],
		done: [A],
		left: [B1],
		verdict: { kind: 'refused', reason: 'split', entry: 0 },
	},
	{
		title:
			'idle entries before, between and after the touching ones -> the verdict by the touching ones',
		lots: FIVE,
		work: ['src/b.ts', 'src/d.ts'],
		done: ['src/b.ts'],
		left: ['src/d.ts'],
		verdict: { kind: 'declared', index: 1, of: 5 },
	},
	{
		title:
			'a folder entry: its new untracked file in left while its tracked files are committed -> refused split',
		lots: [
			{ paths: ['src/lib/'], message: 'feat(lib): the folder effect' },
			{ paths: [B1], message: 'feat(b): the second effect' },
		],
		work: ['src/lib/x.ts', 'src/lib/new.ts', B1],
		done: ['src/lib/x.ts'],
		left: ['src/lib/new.ts', B1],
		verdict: { kind: 'refused', reason: 'split', entry: 0 },
	},
	{
		title: 'a folder entry committed, a later file left -> declared index 0',
		lots: [
			{ paths: ['src/lib/'], message: 'feat(lib): the folder effect' },
			{ paths: [B1], message: 'feat(b): the second effect' },
		],
		work: ['src/lib/x.ts', 'src/lib/y.ts', B1],
		done: ['src/lib/x.ts', 'src/lib/y.ts'],
		left: [B1],
		verdict: { kind: 'declared', index: 0, of: 2 },
	},
	{
		title:
			'entry 1 committed, a path of entry 2 written and left, entry 3 untouched -> declared index 0',
		lots: THREE,
		work: [A, B1],
		done: [A],
		left: [B1],
		verdict: { kind: 'declared', index: 0, of: 3 },
	},
	{
		title: 'a path in done and left, not in work -> refused reverted, entry 0, naming the path',
		lots: THREE,
		work: [B1, B2],
		done: [A, B1, B2],
		left: [A, C],
		verdict: { kind: 'refused', reason: 'reverted', entry: 0, paths: [A] },
	},
	{
		title:
			'an entry with one path unstaged and one staged then changed back -> reverted, naming the second',
		lots: THREE,
		work: [A, B1],
		done: [A, B2],
		left: [B1, B2, C],
		verdict: { kind: 'refused', reason: 'reverted', entry: 1, paths: [B2] },
	},
	{
		title:
			'a scoped path in no entry, left out while the last entry is committed -> refused split, the last entry',
		lots: THREE,
		work: [A, B1, B2, C, 'src/zz.ts'],
		done: [A, B1, B2, C],
		left: ['src/zz.ts'],
		verdict: { kind: 'refused', reason: 'split', entry: 2, paths: ['src/zz.ts'] },
	},
	{
		title: 'a base of kind head, a whole commit -> whole',
		lots: THREE,
		work: [A, B1, B2, C],
		done: [A, B1, B2, C],
		left: [],
		baseKind: 'head',
		verdict: { kind: 'whole' },
	},
	{
		title: 'an overlapping stored brief, a whole commit -> whole',
		lots: [
			{ paths: ['src/'], message: 'feat(a): the folder effect' },
			{ paths: [B1], message: 'feat(b): the file effect' },
		],
		work: [A, B1],
		done: [A, B1],
		left: [],
		verdict: { kind: 'whole' },
	},
	{
		title: 'a base of kind head, a partial commit -> refused no-base',
		lots: THREE,
		work: [A, B1, B2, C],
		done: [A],
		left: [B1, B2, C],
		baseKind: 'head',
		verdict: { kind: 'refused', reason: 'no-base', entry: 1, paths: [B1, B2, C] },
	},
	{
		title:
			'overlap file/file, both entries name src/a.ts, a partial commit -> overlap src/a.ts, entries 0, 1',
		lots: [
			{ paths: [A], message: 'feat(a): the first effect' },
			{ paths: [A], message: 'feat(b): the second effect' },
		],
		work: [A, B1],
		done: [A],
		left: [B1],
		verdict: { kind: 'refused', reason: 'overlap', earlier: 0, later: 1, shared: A },
	},
	{
		title:
			'overlap folder then file, src/ then src/b1.ts, a partial commit -> overlap src/b1.ts, entries 0, 1',
		lots: [
			{ paths: ['src/'], message: 'feat(a): the folder effect' },
			{ paths: [B1], message: 'feat(b): the file effect' },
		],
		work: [A, B1],
		done: [A],
		left: [B1],
		verdict: { kind: 'refused', reason: 'overlap', earlier: 0, later: 1, shared: B1 },
	},
	{
		title:
			'overlap file then folder, src/a.ts then src/, a partial commit -> overlap src/a.ts, entries 0, 1',
		lots: [
			{ paths: [A], message: 'feat(a): the file effect' },
			{ paths: ['src/'], message: 'feat(b): the folder effect' },
		],
		work: [A, B1],
		done: [A],
		left: [B1],
		verdict: { kind: 'refused', reason: 'overlap', earlier: 0, later: 1, shared: A },
	},
	{
		title:
			'overlap folder/folder, src/lib/ then src/, a partial commit -> overlap src/lib/, entries 0, 1',
		lots: [
			{ paths: ['src/lib/'], message: 'feat(a): the inner folder effect' },
			{ paths: ['src/'], message: 'feat(b): the outer folder effect' },
		],
		work: ['src/lib/x.ts', B1],
		done: ['src/lib/x.ts'],
		left: [B1],
		verdict: { kind: 'refused', reason: 'overlap', earlier: 0, later: 1, shared: 'src/lib/' },
	},
]

describe('declaredCommitOf', () => {
	it.each(VERDICT_ROWS)('$title', ({ lots, work, done, left, baseKind, verdict }) => {
		expect(
			declaredCommitOf({ lots, work, done, left, baseKind: baseKind ?? 'fork' }),
		).toMatchObject(verdict)
	})
})
