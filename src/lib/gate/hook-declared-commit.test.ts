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

/** A row of the D7 block, which states its base kind. */
type UnplacedRow = Omit<VerdictRow, 'baseKind'> & { baseKind: 'fork' | 'head' }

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
		title: 'a scoped path in no entry, left alone -> refused unplaced, naming it',
		lots: THREE,
		work: [A, 'src/new.ts'],
		done: [A],
		left: ['src/new.ts'],
		verdict: { kind: 'refused', reason: 'unplaced', paths: ['src/new.ts'] },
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
		left: [A],
		verdict: { kind: 'refused', reason: 'reverted', entry: 0, paths: [A] },
	},
	{
		title:
			'an entry with one path unstaged and one staged then changed back -> reverted, naming the second',
		lots: THREE,
		work: [A, B1],
		done: [A, B2],
		left: [B1, B2],
		verdict: { kind: 'refused', reason: 'reverted', entry: 1, paths: [B2] },
	},
	{
		title:
			'a scoped path in no entry, left out while the last entry is committed -> refused unplaced, not split',
		lots: THREE,
		work: [A, B1, B2, C, 'src/zz.ts'],
		done: [A, B1, B2, C],
		left: ['src/zz.ts'],
		verdict: { kind: 'refused', reason: 'unplaced', paths: ['src/zz.ts'] },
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
			{ paths: [A, B1], message: 'feat(b): the second effect' },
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

/** The paths of the `UNPLACED_ROWS`: in the scope, in no entry of `THREE`. */
const NEW = 'src/new.ts'
const ZZ = 'src/zz.ts'

/** D7: a held path in no entry is refused `unplaced` first, every such path named, sorted; a folder entry places its new file. */
const UNPLACED_ROWS: UnplacedRow[] = [
	{
		title: 'H1: a left-out new file in no entry -> refused unplaced, naming it',
		lots: THREE,
		work: [A, B1, B2, NEW],
		done: [A],
		left: [B1, B2, NEW],
		baseKind: 'fork',
		verdict: { kind: 'refused', reason: 'unplaced', paths: [NEW] },
	},
	{
		title: 'two paths in no entry, one staged and one left -> refused unplaced, both named, sorted',
		lots: THREE,
		work: [A, ZZ, B1, B2, NEW],
		done: [A, ZZ],
		left: [B1, B2, NEW],
		baseKind: 'fork',
		verdict: { kind: 'refused', reason: 'unplaced', paths: [NEW, ZZ] },
	},
	{
		title: 'H2: a deleted file in no entry, staged with entry 1 -> refused unplaced, naming it',
		lots: THREE,
		work: [A, B1, B2, 'src/gone.ts'],
		done: [A, 'src/gone.ts'],
		left: [B1, B2],
		baseKind: 'fork',
		verdict: { kind: 'refused', reason: 'unplaced', paths: ['src/gone.ts'] },
	},
	{
		title: 'H3: a whole commit holding a path in no entry -> refused unplaced before whole',
		lots: THREE,
		work: [A, B1, B2, C, NEW],
		done: [A, B1, B2, C, NEW],
		left: [],
		baseKind: 'fork',
		verdict: { kind: 'refused', reason: 'unplaced', paths: [NEW] },
	},
	{
		title:
			'H5: a new file under a folder lot path, its entry committed -> placed: declared index 0',
		lots: [
			{ paths: ['src/lib/'], message: 'feat(lib): the folder effect' },
			{ paths: [B1], message: 'feat(b): the second effect' },
		],
		work: ['src/lib/new.ts', B1],
		done: ['src/lib/new.ts'],
		left: [B1],
		baseKind: 'fork',
		verdict: { kind: 'declared', index: 0, of: 2 },
	},
	{
		title:
			'H6: a rename from a placed path to a path in no entry -> refused unplaced naming the new side',
		lots: THREE,
		work: [A, 'src/moved.ts', B1],
		done: [A, 'src/moved.ts'],
		left: [B1],
		baseKind: 'fork',
		verdict: { kind: 'refused', reason: 'unplaced', paths: ['src/moved.ts'] },
	},
	{
		title:
			'D7: a staged path in no entry with the last entry committed, entry 2 left -> refused unplaced, not order',
		lots: THREE,
		work: [B1, B2, C, ZZ],
		done: [C, ZZ],
		left: [B1, B2],
		baseKind: 'fork',
		verdict: { kind: 'refused', reason: 'unplaced', paths: [ZZ] },
	},
	{
		title:
			'a base of kind head, a partial commit leaving a path in no entry -> unplaced before no-base',
		lots: THREE,
		work: [A, B1, B2, C, NEW],
		done: [A],
		left: [B1, B2, C, NEW],
		baseKind: 'head',
		verdict: { kind: 'refused', reason: 'unplaced', paths: [NEW] },
	},
	{
		title:
			'an overlapping brief, a partial commit leaving a path in no entry -> unplaced before overlap',
		lots: [
			{ paths: [A], message: 'feat(a): the first effect' },
			{ paths: [A, B1], message: 'feat(b): the second effect' },
		],
		work: [A, B1, NEW],
		done: [A],
		left: [B1, NEW],
		baseKind: 'fork',
		verdict: { kind: 'refused', reason: 'unplaced', paths: [NEW] },
	},
]

describe('declaredCommitOf', () => {
	it.each(VERDICT_ROWS)('$title', ({ lots, work, done, left, baseKind, verdict }) => {
		expect(
			declaredCommitOf({ lots, work, done, left, baseKind: baseKind ?? 'fork' }),
		).toMatchObject(verdict)
	})
})

describe('declaredCommitOf - a path in no entry (D7)', () => {
	it.each(UNPLACED_ROWS)('$title', ({ lots, work, done, left, baseKind, verdict }) => {
		expect(declaredCommitOf({ lots, work, done, left, baseKind })).toMatchObject(verdict)
	})
})
