/**
 * The sweep of a store's settled lots over real repositories: which lots it decides, what the deadline, the lock and
 * the landing grace leave alone, and how its removals are signed.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { LANDING_NOW } from '../../../test/landing-lot.constants.ts'
import {
	cancelLot,
	cardsLogOf,
	landingLotOf,
	registerLotEntry,
	removeLotWorktree,
	writeLandedFact,
	writeLandingRecord,
} from '../../../test/landing-lot.ts'
import { changeRequestOf, headOf, landingHostOf } from '../../../test/landing-repository.ts'
import { recordedRoundOf, removalsOf } from '../../../test/lot-prune-workspace.ts'
import { otherLivePid } from '../../../test/other-live-pid.ts'
import { landedLotOf, targetOf } from '../../../test/settled-lots.ts'
import { questionOf, transitionOf } from '../../../test/store-records.ts'
import { landedRoundLotOf, runOf, sweep } from '../../../test/sweep-settled.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readCardsLog } from '../events/cards-log.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { processStartTime } from '../process-start-time.ts'
import {
	SWEEP_KIND_LABELS,
	SWEEP_LINE,
	SWEEP_LINE_NONE_KEPT,
	SWEEP_LOCK_FILE,
	SWEEP_REASON_COUNT,
	SWEEP_SKIPPED,
} from './sweep-settled.constants.ts'
import { sweepLineOf } from './sweep-settled.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'
import type { SweepKind, SweepResult, SweepRun } from './sweep-settled.types.ts'

const MINUTE = 60_000
/** Past the grace of a lot whose landing fact is written at `LANDING_NOW`. */
const AGED = new Date(LANDING_NOW.getTime() + 60 * 60_000)
/** A deadline no case reaches. */
const IN_TIME = Number.MAX_SAFE_INTEGER
const PAST_DEADLINE = 0
/** The name of the second lot `targetOf` makes. */
const TARGET = '0002-repo-y'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The lots a sweep decided, and how many it counted as not settled. */
function decidedOf(result: SweepResult): { candidates: string[]; notSettled: number | undefined } {
	const run = runOf(result)
	return { candidates: run.candidates, notSettled: run.counts.kinds.notSettled }
}

describe('the lots a sweep decides', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{
			state: 'committed, landed and aged, with its worktree',
			later: [],
			arrange: function landed(target: LandingLot) {
				writeLandedFact({ lot: target, tip: target.tip })
			},
			candidates: [TARGET],
			hostAsked: false,
			notSettled: undefined,
		},
		{
			state: 'committed, landed and aged, with only a recorded throwaway',
			later: [],
			arrange: function throwawayOnly(target: LandingLot) {
				recordedRoundOf({ lot: target, round: 1, changed: { 'src/y.ts': 'export const y = 1\n' } })
				writeLandedFact({ lot: target, tip: headOf(target.worktree) })
				removeLotWorktree(target)
			},
			candidates: [TARGET],
			hostAsked: false,
			notSettled: undefined,
		},
		{
			state: 'committed, landed and aged, with neither worktree nor throwaway',
			later: [],
			arrange: function nothingLeft(target: LandingLot) {
				writeLandedFact({ lot: target, tip: target.tip })
				removeLotWorktree(target)
			},
			candidates: [],
			hostAsked: false,
			notSettled: undefined,
		},
		{
			state: 'committed and not merged',
			later: [],
			arrange: function committed(target: LandingLot) {
				registerLotEntry({ lot: target })
			},
			candidates: [],
			hostAsked: true,
			notSettled: 1,
		},
		{
			state: 'working',
			later: [],
			arrange: function untouched() {},
			candidates: [],
			hostAsked: false,
			notSettled: undefined,
		},
		{
			state: 'input-required',
			later: [transitionOf({ seq: 2, question: questionOf(1) })],
			arrange: function untouched() {},
			candidates: [],
			hostAsked: false,
			notSettled: undefined,
		},
		{
			state: 'failed',
			later: [transitionOf({ seq: 2, state: 'failed' })],
			arrange: function untouched() {},
			candidates: [],
			hostAsked: false,
			notSettled: undefined,
		},
		{
			state: 'canceled',
			later: [],
			arrange: cancelLot,
			candidates: [],
			hostAsked: false,
			notSettled: undefined,
		},
		{
			state: 'ready with no change request',
			later: [transitionOf({ seq: 2, state: 'ready' })],
			arrange: function untouched() {},
			candidates: [],
			hostAsked: false,
			notSettled: undefined,
		},
	])(
		'`sweepOf`, a lot $state → a candidate only landed, aged, with a worktree or throwaway',
		({ later, arrange, candidates, hostAsked, notSettled }) => {
			const target = targetOf({ lot: landingLotOf(), later })
			arrange(target)
			const { host, asked } = landingHostOf({})

			expect({
				...decidedOf(sweep({ lot: target, now: AGED, host, processes: [], deadline: IN_TIME })),
				hostAsked: asked.length > 0,
			}).toEqual({ candidates, hostAsked, notSettled })
		},
	)

	it('`sweepOf`, a ready lot whose change request merged → not a candidate as it settles, one once aged', () => {
		const target = targetOf({
			lot: landingLotOf(),
			later: [transitionOf({ seq: 2, state: 'ready' })],
		})
		writeLandingRecord({ lot: target, number: 9 })
		const merged = changeRequestOf({ number: 9, state: 'merged', head: target.tip })
		const { host } = landingHostOf({
			byNumber: { 9: merged },
			byBranch: { [target.branch]: merged },
		})
		const params = { lot: target, host, processes: [], deadline: IN_TIME }

		expect([
			runOf(sweep({ ...params, now: LANDING_NOW })).candidates,
			runOf(sweep({ ...params, now: AGED })).candidates,
		]).toEqual([[], [TARGET]])
	})
})

/** A run with its summary line, nothing counted outside the engine. */
function linedOf(result: SweepResult): { run: SweepRun; line: string } {
	const run = runOf(result)
	return { run, line: sweepLineOf({ run, outside: 0 }) }
}

/** The line of a sweep that closed one lot's item and left a second lot for `kind`. */
function oneClosedOneLeft(kind: SweepKind): string {
	const reasons = fillMessage({
		template: SWEEP_REASON_COUNT,
		values: { count: '1', reason: SWEEP_KIND_LABELS[kind] },
	})
	return fillMessage({ template: SWEEP_LINE, values: { n: '2', c: '1', m: '1', reasons, o: '0' } })
}

describe('what a sweep leaves alone', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{
			when: 'past',
			deadline: PAST_DEADLINE,
			unread: [TARGET],
			left: 'hostUnread' as const,
			hostAsked: false,
		},
		{
			when: 'ahead',
			deadline: IN_TIME,
			unread: [],
			left: 'notSettled' as const,
			hostAsked: true,
		},
	])(
		'`sweepOf`, the deadline $when, one lot needing the host → counted host unread when past, others closed',
		({ deadline, unread, left, hostAsked }) => {
			const lot = landedLotOf()
			registerLotEntry({ lot: targetOf({ lot, later: [] }) })
			const { host, asked } = landingHostOf({})

			expect({
				...linedOf(sweep({ lot, now: AGED, host, processes: [], deadline })),
				hostAsked: asked.length > 0,
			}).toEqual({
				run: {
					candidates: [lot.name],
					closed: [{ lot: lot.name, item: 'worktree', path: lot.worktree }],
					kept: [],
					hostUnread: unread,
					leftLots: [],
					reclaimed: [],
					staleLots: [],
					counts: { kinds: { [left]: 1 }, texts: {} },
				},
				line: oneClosedOneLeft(left),
				hostAsked,
			})
			expect(existsSync(lot.worktree)).toBe(false)
		},
	)

	it.each([
		{
			which: 'a lot needing a host read',
			arrange: function needsHost(): { lot: LandingLot; run: SweepRun } {
				const lot = landingLotOf()
				registerLotEntry({ lot })
				const run: SweepRun = {
					candidates: [],
					closed: [],
					kept: [],
					hostUnread: [lot.name],
					leftLots: [],
					reclaimed: [],
					staleLots: [],
					reclaimFailed: undefined,
					counts: { kinds: { hostUnread: 1 }, texts: {} },
				}
				return { lot, run }
			},
			stands: true,
		},
		{
			which: 'a lot with a live landed fact',
			arrange: function factHeld(): { lot: LandingLot; run: SweepRun } {
				const lot = landedLotOf()
				const run: SweepRun = {
					candidates: [lot.name],
					closed: [{ lot: lot.name, item: 'worktree', path: lot.worktree }],
					kept: [],
					hostUnread: [],
					leftLots: [],
					reclaimed: [],
					staleLots: [],
					reclaimFailed: undefined,
					counts: { kinds: {}, texts: {} },
				}
				return { lot, run }
			},
			stands: false,
		},
	])(
		'`sweepOf`, no host, $which → host unread only when its landing needs one',
		({ arrange, stands }) => {
			const { lot, run } = arrange()

			expect(sweep({ lot, now: AGED, host: undefined, processes: [], deadline: IN_TIME })).toEqual(
				run,
			)
			expect(existsSync(lot.worktree)).toBe(stands)
		},
	)

	it('`sweepOf`, the host refusing the read in time → counted host unread, never not settled; others closed', () => {
		const lot = landedLotOf()
		registerLotEntry({ lot: targetOf({ lot, later: [] }) })
		const { host } = landingHostOf({ refusal: 'the host is unreachable' })

		const { run, line } = linedOf(sweep({ lot, now: AGED, host, processes: [], deadline: IN_TIME }))

		expect({ closed: run.closed.map((one) => one.lot), unread: run.hostUnread, line }).toEqual({
			closed: [lot.name],
			unread: [TARGET],
			line: oneClosedOneLeft('hostUnread'),
		})
	})

	it('`sweepOf`, the lock held by another process → skipped naming the pid, nothing closed', () => {
		const lot = landedLotOf()
		const pid = otherLivePid()
		writeFileSync(
			join(lot.workspace.store, SWEEP_LOCK_FILE),
			`${pid}\n${processStartTime(pid) ?? ''}\n`,
		)
		const { host } = landingHostOf({})

		expect(sweep({ lot, now: AGED, host, processes: [], deadline: IN_TIME })).toEqual({
			skipped: fillMessage({ template: SWEEP_SKIPPED, values: { n: String(pid) } }),
		})
		expect(existsSync(lot.worktree)).toBe(true)
	})

	it.each([
		{ minutes: 5, candidates: [], stands: true },
		{ minutes: 10, candidates: ['0001-repo-x'], stands: false },
		{ minutes: 11, candidates: ['0001-repo-x'], stands: false },
	])(
		'`sweepOf`, a lot landed $minutes minutes ago → not a candidate within the grace',
		({ minutes, candidates, stands }) => {
			const lot = landedLotOf()
			const now = new Date(LANDING_NOW.getTime() + minutes * MINUTE)
			const { host } = landingHostOf({})

			expect(runOf(sweep({ lot, now, host, processes: [], deadline: IN_TIME })).candidates).toEqual(
				candidates,
			)
			expect(existsSync(lot.worktree)).toBe(stands)
		},
	)
})

/** The kinds of item a run closed, with its summary line. */
function closedLineOf(result: SweepResult): { closed: string[]; line: string } {
	const { run, line } = linedOf(result)
	return { closed: run.closed.map((one) => one.item), line }
}

describe('who signs what a sweep removes', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('`CardBy` of a worktree the sweep closes → its card line is signed lot-sweep', () => {
		const lot = landedLotOf()
		const { host } = landingHostOf({})

		expect({
			...closedLineOf(sweep({ lot, now: AGED, host, processes: [], deadline: IN_TIME })),
			by: readCardsLog({ file: cardsLogOf(lot) })
				.cards.filter((card) => card.lot === lot.name)
				.map((card) => card.by),
		}).toEqual({
			closed: ['worktree'],
			line: fillMessage({ template: SWEEP_LINE_NONE_KEPT, values: { n: '1', c: '1', o: '0' } }),
			by: ['lot-sweep'],
		})
	})

	it('`RemovalBy` of a throwaway the sweep removes → its removing line is signed lot-sweep', () => {
		const { lot, throwaway } = landedRoundLotOf()

		expect({
			closed: runOf(
				sweep({ lot, now: AGED, host: landingHostOf({}).host, processes: [], deadline: IN_TIME }),
			)
				.closed.map((one) => one.path)
				.sort(),
			by: removalsOf(lot)
				.filter((removal) => removal.item === 'throwaway')
				.map((removal) => [removal.by, removal.outcome]),
		}).toEqual({ closed: [lot.worktree, throwaway], by: [['lot-sweep', 'trashed']] })
	})
})
