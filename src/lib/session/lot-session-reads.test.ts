/**
 * `lotSessionOf` and `sessionTokensText`, what the session reads beside its counts (CB1 section 3.2): the tokens of
 * its ended runs, the renewal recorded in it, the running start of the walk's timeline.
 */
import {
	renewDue,
	sessionStart,
	sessionTimeOf,
	stationEnd,
} from '../../../test/lot-session-events.ts'
import { lotSessionOf, sessionTokensText } from './lot-session.ts'

import { describe, expect, it } from 'vitest'

import type { LotEvent } from '../events/event.types.ts'
import type { LotTokenTotal } from '../events/token-totals.types.ts'
import type { TimelineEntry } from '../store/next-station.types.ts'
import type { SessionRenew } from './lot-session.types.ts'

type TokenRow = { name: string; events: LotEvent[]; expected: LotTokenTotal; text: string }

const TOKEN_ROWS: TokenRow[] = [
	{
		name: 'no station reported tokens: value null, tokens n/a',
		events: [stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 })],
		expected: { value: null, exact: false, notExact: 1, stations: 1 },
		text: 'tokens n/a',
	},
	{
		name: 'every station reported exactly 1,200,000: tokens 1.2M',
		events: [
			stationEnd({
				second: 1,
				run: 'r1',
				station: 'implementer',
				step: 1,
				tokens: { total: 700_000 },
			}),
			stationEnd({
				second: 2,
				run: 'r2',
				station: 'reviewer',
				round: 1,
				tokens: { total: 500_000 },
			}),
		],
		expected: { value: 1_200_000, exact: true, notExact: 0, stations: 2 },
		text: 'tokens 1.2M',
	},
	{
		name: 'one of two stations reported: a lower bound, tokens ≥ 1k',
		events: [
			stationEnd({
				second: 1,
				run: 'r1',
				station: 'implementer',
				step: 1,
				tokens: { total: 1_000 },
			}),
			stationEnd({ second: 2, run: 'r2', station: 'reviewer', round: 1 }),
		],
		expected: { value: 1_000, exact: false, notExact: 1, stations: 2 },
		text: 'tokens ≥ 1k',
	},
	{
		name: 'a run ended before the session start: its tokens are not counted',
		events: [
			stationEnd({
				second: 1,
				run: 'r1',
				station: 'implementer',
				step: 1,
				tokens: { total: 900_000 },
			}),
			sessionStart({ second: 2 }),
			stationEnd({
				second: 3,
				run: 'r2',
				station: 'implementer',
				step: 2,
				tokens: { total: 1_000 },
			}),
		],
		expected: { value: 1_000, exact: true, notExact: 0, stations: 1 },
		text: 'tokens 1k',
	},
]

const RENEWED: SessionRenew = {
	at: sessionTimeOf({ second: 3 }),
	reason: 'context 150k',
	due: 'steps',
	forced: false,
	partial: false,
}

type RenewRow = { name: string; events: LotEvent[]; expected: SessionRenew | null }

const RENEW_ROWS: RenewRow[] = [
	{
		name: 'a renew-due after the session start: renew set from its fields',
		events: [sessionStart({ second: 1 }), renewDue({ second: 3, reason: 'context 150k' })],
		expected: RENEWED,
	},
	{
		name: 'a renew-due that was forced, left a partial worktree and was due by rounds: those fields',
		events: [
			sessionStart({ second: 1 }),
			renewDue({ second: 3, reason: 'context 150k', due: 'rounds', forced: true, partial: true }),
		],
		expected: { ...RENEWED, due: 'rounds', forced: true, partial: true },
	},
	{
		name: 'a renew-due before the session start: a later start clears it',
		events: [renewDue({ second: 1 }), sessionStart({ second: 2 })],
		expected: null,
	},
	{
		name: 'a renew-due with no session start: the whole lot is the session, renew set',
		events: [renewDue({ second: 3, reason: 'context 150k' })],
		expected: RENEWED,
	},
]

const OPEN_START: TimelineEntry = {
	kind: 'station.start',
	run: 'r2',
	station: 'reviewer',
	round: 1,
	at: sessionTimeOf({ second: 2 }),
}

type RunningRow = { name: string; timeline: TimelineEntry[]; expected: unknown }

const RUNNING_ROWS: RunningRow[] = [
	{
		name: 'a timeline whose running start is a start: its run, station and at',
		timeline: [
			{
				kind: 'station.start',
				run: 'r1',
				station: 'implementer',
				step: 1,
				at: '2026-11-30T09:00:00.000Z',
			},
			{ kind: 'station.end', run: 'r1', station: 'implementer', step: 1 },
			OPEN_START,
		],
		expected: { run: 'r2', station: 'reviewer', at: sessionTimeOf({ second: 2 }) },
	},
	{
		name: 'an open start, then an end of another run that has no start: the open start still runs',
		timeline: [
			{
				kind: 'station.start',
				run: 'r1',
				station: 'implementer',
				step: 1,
				at: sessionTimeOf({ second: 1 }),
			},
			{ kind: 'station.end', run: 'r0', station: 'reviewer', round: 1 },
		],
		expected: { run: 'r1', station: 'implementer', at: sessionTimeOf({ second: 1 }) },
	},
	{
		name: 'an open start, then a check: the open start still runs',
		timeline: [
			{
				kind: 'station.start',
				run: 'r1',
				station: 'implementer',
				step: 1,
				at: sessionTimeOf({ second: 1 }),
			},
			{ kind: 'check', check: 'tdd-red', passed: true, throwaway: false },
		],
		expected: { run: 'r1', station: 'implementer', at: sessionTimeOf({ second: 1 }) },
	},
	{
		name: 'a timeline with no running start: null',
		timeline: [
			{ ...OPEN_START },
			{ kind: 'station.end', run: 'r2', station: 'reviewer', round: 1 },
		],
		expected: null,
	},
	{
		name: 'an empty timeline: null',
		timeline: [],
		expected: null,
	},
]

describe('session tokens', () => {
	for (const row of TOKEN_ROWS)
		it(row.name, () => {
			expect({
				tokens: lotSessionOf({ events: row.events, timeline: [] }).tokens,
				text: sessionTokensText({
					total: lotSessionOf({ events: row.events, timeline: [] }).tokens,
				}),
			}).toEqual({ tokens: row.expected, text: row.text })
		})
})

describe('the renewal recorded in the session', () => {
	for (const row of RENEW_ROWS)
		it(row.name, () => {
			expect(lotSessionOf({ events: row.events, timeline: [] }).renew).toEqual(row.expected)
		})
})

describe('the running start of the walk', () => {
	for (const row of RUNNING_ROWS)
		it(row.name, () => {
			expect(lotSessionOf({ events: [], timeline: row.timeline }).running).toEqual(row.expected)
		})
})
