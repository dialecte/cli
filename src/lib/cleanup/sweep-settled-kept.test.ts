/**
 * What a sweep keeps of a store's settled lots, over real repositories: each item with why, its count by label, the
 * summary line, and the folders left as they were.
 */
import { realpathSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { LANDING_NOW } from '../../../test/landing-lot.constants.ts'
import { registerLotEntry, removeLotWorktree, writeLandedFact } from '../../../test/landing-lot.ts'
import { headOf, landingHostOf } from '../../../test/landing-repository.ts'
import { pointIdentityAt } from '../../../test/lot-keep-workspace.ts'
import { WORKING_PID } from '../../../test/lot-prune-workspace.constants.ts'
import { filesOf, recordedRoundOf } from '../../../test/lot-prune-workspace.ts'
import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { landedLotOf, targetOf } from '../../../test/settled-lots.ts'
import { landedRoundLotOf, runOf, sweep } from '../../../test/sweep-settled.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { WORKTREES_FOLDER } from '../workspace.constants.ts'
import { listWorktrees } from '../worktree/add-worktree.ts'
import {
	SWEEP_KIND_LABELS,
	SWEEP_LINE,
	SWEEP_REASON_COUNT,
	SWEEP_REASON_SEPARATOR,
} from './sweep-settled.constants.ts'
import { sweepLineOf } from './sweep-settled.ts'
import { THROWAWAY_KEEP_REASONS } from './throwaway-proof.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'
import type { ProcessFolder } from '../worktree/worktree.types.ts'
import type {
	KeptItem,
	SweepCounts,
	SweepKind,
	SweepResult,
	SweepRun,
} from './sweep-settled.types.ts'

/** Past the grace of a lot whose landing fact is written at `LANDING_NOW`. */
const AGED = new Date(LANDING_NOW.getTime() + 60 * 60_000)
/** A deadline no case reaches. */
const IN_TIME = Number.MAX_SAFE_INTEGER

/** The reason of a round-1 throwaway holding the two changed paths `changeOf` writes. */
const DIFFERS = fillMessage({
	template: THROWAWAY_KEEP_REASONS.differs,
	values: { round: '1', count: '2', path: 'src/notes.ts' },
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** What a case compares of a run: the kept items by lot, the counts, the line with nothing outside the engine. */
function summaryOf(result: SweepResult): {
	kept: KeptItem[]
	counts: SweepRun['counts']
	line: string
} {
	const run = runOf(result)
	return {
		kept: run.kept.slice().sort((first, second) => first.lot.localeCompare(second.lot)),
		counts: run.counts,
		line: sweepLineOf({ run, outside: 0 }),
	}
}

/** How many of the kept items carry each reason. */
function textCountsOf(kept: readonly KeptItem[]): Record<string, number> {
	const texts: Record<string, number> = {}
	for (const { reason } of kept) texts[reason] = (texts[reason] ?? 0) + 1
	return texts
}

/** One reason's count as the line says it. */
function countOf(params: { count: number; reason: string }): string {
	const { count, reason } = params
	return fillMessage({ template: SWEEP_REASON_COUNT, values: { count: String(count), reason } })
}

/** The line of a sweep with nothing outside the engine: the sweep's own labels, then the texts sorted. */
function lineOf(params: {
	swept: number
	closed: number
	kinds: SweepCounts['kinds']
	texts: Record<string, number>
}): string {
	const { kinds, texts } = params
	const counted: [number, string][] = [
		...(Object.keys(SWEEP_KIND_LABELS) as SweepKind[]).flatMap((kind): [number, string][] => {
			const count = kinds[kind]
			return count === undefined ? [] : [[count, SWEEP_KIND_LABELS[kind]]]
		}),
		...Object.keys(texts)
			.sort()
			.map((text): [number, string] => [texts[text], text]),
	]
	return fillMessage({
		template: SWEEP_LINE,
		values: {
			n: String(params.swept),
			c: String(params.closed),
			m: String(counted.reduce((sum, [count]) => sum + count, 0)),
			reasons: counted
				.map(([count, reason]) => countOf({ count, reason }))
				.join(SWEEP_REASON_SEPARATOR),
			o: '0',
		},
	})
}

/** A case's lot, the processes listed, the items the sweep must keep and the folders that must stay as they are. */
type KeptCase = {
	lot: LandingLot
	processes: ProcessFolder[]
	kept: KeptItem[]
	/** The lots the line says it swept. */
	swept: number
	/** The lots left for a reason of the sweep's own. */
	kinds: SweepCounts['kinds']
	folders: string[]
}

/** The lot's worktree as kept for a file git status lists. */
function dirtyOf(lot: LandingLot): KeptItem {
	writeFiles({ root: lot.worktree, files: { 'src/notes.ts': 'export const notes = 1\n' } })
	return {
		lot: lot.name,
		item: 'worktree',
		path: lot.worktree,
		reason: `dirty: 1 path(s) git status lists in ${lot.worktree}`,
	}
}

/** The lot's worktree as kept for a process working in it, with that process. */
function heldOf(lot: LandingLot): { kept: KeptItem; processes: ProcessFolder[] } {
	return {
		kept: {
			lot: lot.name,
			item: 'worktree',
			path: lot.worktree,
			reason: `a process works in ${lot.worktree}: pid ${WORKING_PID}`,
		},
		processes: [{ pid: WORKING_PID, folder: lot.worktree }],
	}
}

/** A throwaway's two uncommitted changes: a file modified, a file untracked. */
function changeOf(throwaway: string): void {
	writeFiles({
		root: throwaway,
		files: { 'src/x.ts': 'export const x = 12\n', 'src/notes.ts': 'export const notes = 1\n' },
	})
}

describe('the settled items a sweep keeps', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{
			held: 'a dirty worktree',
			arrange: function dirty(): KeptCase {
				const lot = landedLotOf()
				return {
					lot,
					processes: [],
					kept: [dirtyOf(lot)],
					swept: 1,
					kinds: {},
					folders: [lot.worktree],
				}
			},
		},
		{
			held: 'a process-held worktree',
			arrange: function processHeld(): KeptCase {
				const lot = landedLotOf()
				const { kept, processes } = heldOf(lot)
				return {
					lot,
					processes,
					kept: [kept],
					swept: 1,
					kinds: {},
					folders: [lot.worktree],
				}
			},
		},
		{
			held: 'a dirty and a process-held worktree of two lots',
			arrange: function both(): KeptCase {
				const lot = landedLotOf()
				const other = targetOf({ lot, later: [] })
				writeLandedFact({ lot: other, tip: other.tip })
				const { kept, processes } = heldOf(other)
				return {
					lot,
					processes,
					kept: [dirtyOf(lot), kept],
					swept: 2,
					kinds: {},
					folders: [lot.worktree, other.worktree],
				}
			},
		},
		{
			held: 'the dirty worktrees of two lots',
			arrange: function twoDirty(): KeptCase {
				const lot = landedLotOf()
				const other = targetOf({ lot, later: [] })
				writeLandedFact({ lot: other, tip: other.tip })
				return {
					lot,
					processes: [],
					kept: [dirtyOf(lot), dirtyOf(other)],
					swept: 2,
					kinds: {},
					folders: [lot.worktree, other.worktree],
				}
			},
		},
		{
			held: 'a dirty worktree beside a lot not merged',
			arrange: function besideUnmerged(): KeptCase {
				const lot = landedLotOf()
				registerLotEntry({ lot: targetOf({ lot, later: [] }) })
				return {
					lot,
					processes: [],
					kept: [dirtyOf(lot)],
					swept: 2,
					kinds: { notSettled: 1 },
					folders: [lot.worktree],
				}
			},
		},
		{
			held: 'the throwaways of two lots kept with one same text',
			arrange: function sameText(): KeptCase {
				const { lot, throwaway } = landedRoundLotOf()
				const other = targetOf({ lot, later: [] })
				const round = recordedRoundOf({
					lot: other,
					round: 1,
					changed: { 'src/x.ts': 'export const x = 21\n' },
				})
				writeLandedFact({ lot: other, tip: headOf(other.worktree) })
				const kept = [
					{ of: lot, path: throwaway },
					{ of: other, path: round.path },
				].map(function keptOf({ of, path }): KeptItem {
					changeOf(path)
					removeLotWorktree(of)
					return { lot: of.name, item: 'throwaway', path, reason: DIFFERS }
				})
				return {
					lot,
					processes: [],
					kept,
					swept: 2,
					kinds: {},
					folders: kept.map((one) => one.path),
				}
			},
		},
		{
			held: 'a recorded throwaway with uncommitted changes, its lot worktree gone',
			arrange: function uncommittedThrowaway(): KeptCase {
				const { lot, throwaway } = landedRoundLotOf()
				changeOf(throwaway)
				removeLotWorktree(lot)
				const kept: KeptItem = {
					lot: lot.name,
					item: 'throwaway',
					path: throwaway,
					reason: DIFFERS,
				}
				return {
					lot,
					processes: [],
					kept: [kept],
					swept: 1,
					kinds: {},
					folders: [throwaway],
				}
			},
		},
	])(
		'`sweepOf`, $held → kept and counted by reason, never thrown, still on disk',
		({ arrange }) => {
			const { lot, processes, kept, swept, kinds, folders } = arrange()
			const before = folders.map(filesOf)
			const { host } = landingHostOf({})
			const texts = textCountsOf(kept)

			expect(summaryOf(sweep({ lot, now: AGED, host, processes, deadline: IN_TIME }))).toEqual({
				kept,
				counts: { kinds, texts },
				line: lineOf({ swept, closed: 0, kinds, texts }),
			})
			expect(folders.map(filesOf)).toEqual(before)
		},
	)
})

describe('a registration a sweep leaves', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('`sweepOf`, a worktree registered and gone from disk → counted stale registration, left', () => {
		const lot = landedLotOf()
		rmSync(lot.worktree, { recursive: true })
		const { host } = landingHostOf({})
		const kinds = { staleRegistration: 1 }

		expect(summaryOf(sweep({ lot, now: AGED, host, processes: [], deadline: IN_TIME }))).toEqual({
			kept: [],
			counts: { kinds, texts: {} },
			line: lineOf({ swept: 1, closed: 0, kinds, texts: {} }),
		})
		expect(listWorktrees(lot.workspace.repository).map((listed) => listed.path)).toEqual([
			realpathSync(lot.workspace.repository),
			lot.worktree,
		])
	})
})

describe('a stale registration beside the rest', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('`sweepOf`, one lot with a stale registration and a closed item → n counts it once', () => {
		const { lot } = landedRoundLotOf()
		rmSync(lot.worktree, { recursive: true })
		const { host } = landingHostOf({})
		const kinds = { staleRegistration: 1 }

		expect(summaryOf(sweep({ lot, now: AGED, host, processes: [], deadline: IN_TIME })).line).toBe(
			lineOf({ swept: 1, closed: 1, kinds, texts: {} }),
		)
	})

	it('`sweepOf`, a worktree gone from disk its identity names through a link → still stale', () => {
		const lot = landedLotOf()
		const link = join(temporaryFolder('dialecte-sweep-link-'), 'workspace')
		symlinkSync(realpathSync(lot.workspace.workspace), link)
		pointIdentityAt({
			lotFolder: lot.lotFolder,
			worktree: join(link, WORKTREES_FOLDER, lot.name),
		})
		rmSync(lot.worktree, { recursive: true })
		const { host } = landingHostOf({})

		expect(
			summaryOf(sweep({ lot, now: AGED, host, processes: [], deadline: IN_TIME })).counts,
		).toEqual({ kinds: { staleRegistration: 1 }, texts: {} })
	})
})

describe('the summary line of a sweep', () => {
	it('`sweepOf` line, every kind and two texts → kinds in constant order, then the texts sorted', () => {
		const run: SweepRun = {
			candidates: ['0001-repo-x', '0003-repo-z', '0004-repo-a', '0005-repo-b'],
			closed: [
				{ lot: '0001-repo-x', item: 'worktree', path: '/work/x' },
				{ lot: '0005-repo-b', item: 'worktree', path: '/work/b' },
			],
			kept: [
				{ lot: '0001-repo-x', item: 'throwaway', path: '/work/x-round-1', reason: 'second' },
				{ lot: '0003-repo-z', item: 'worktree', path: '/work/z', reason: 'first' },
				{ lot: '0004-repo-a', item: 'worktree', path: '/work/a', reason: 'first' },
			],
			hostUnread: ['0002-repo-y'],
			leftLots: [{ lot: '0007-repo-d', reason: 'unreadable: /store/0007-repo-d' }],
			reclaimed: [],
			staleLots: ['0001-repo-x'],
			reclaimFailed: undefined,
			counts: {
				kinds: { unreadable: 1, staleRegistration: 1, hostUnread: 1, notSettled: 2 },
				texts: { second: 1, first: 2 },
			},
		}

		expect(sweepLineOf({ run, outside: 3 })).toBe(
			fillMessage({
				template: SWEEP_LINE,
				values: {
					n: '8',
					c: '2',
					m: '8',
					reasons: [
						countOf({ count: 2, reason: SWEEP_KIND_LABELS.notSettled }),
						countOf({ count: 1, reason: SWEEP_KIND_LABELS.hostUnread }),
						countOf({ count: 1, reason: SWEEP_KIND_LABELS.staleRegistration }),
						countOf({ count: 1, reason: SWEEP_KIND_LABELS.unreadable }),
						countOf({ count: 2, reason: 'first' }),
						countOf({ count: 1, reason: 'second' }),
					].join(SWEEP_REASON_SEPARATOR),
					o: '3',
				},
			}),
		)
	})
})
