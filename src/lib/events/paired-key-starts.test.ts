/**
 * `startsOf` and `startOf` (RND-1F rows S1-S3, O1-O3): the one start-by-run reader. The first start `pairRuns` pairs to a
 * run is the start of that run; an event with no run never looks one up.
 */
import { eventOf } from '../../../test/report-events.ts'
import { startOf, startsOf } from './paired-key.ts'

import { describe, expect, it } from 'vitest'

const FIRST = eventOf({
	id: 'ev-first',
	at: '2026-12-01T10:00:00.000Z',
	kind: 'station.start',
	run: 'run-r',
	station: 'implementer',
	step: 1,
})
const SECOND = eventOf({
	id: 'ev-second',
	at: '2026-12-01T10:05:00.000Z',
	kind: 'station.start',
	run: 'run-r',
	station: 'implementer',
	step: 2,
})
const EARLIER_HOST = eventOf({
	id: 'ev-host',
	at: '2026-12-01T09:00:00.000Z',
	kind: 'station.start',
	run: 'run-h',
	station: 'reviewer',
	hostEvent: 'h-1',
})
const DUPLICATE_HOST = eventOf({
	id: 'ev-host-again',
	at: '2026-12-01T09:30:00.000Z',
	kind: 'station.start',
	run: 'run-d',
	station: 'reviewer',
	hostEvent: 'h-1',
})
const LONE_END = eventOf({
	id: 'ev-lone-end',
	at: '2026-12-01T11:00:00.000Z',
	kind: 'station.end',
	run: 'run-lone',
	station: 'reviewer',
})
const RUNLESS = eventOf({
	id: 'ev-runless',
	at: '2026-12-01T11:30:00.000Z',
	kind: 'station.end',
	station: 'reviewer',
})
const END_OF_R = eventOf({
	id: 'ev-end-r',
	at: '2026-12-01T12:00:00.000Z',
	kind: 'station.end',
	run: 'run-r',
	station: 'implementer',
})

type Row = { name: string; run: () => unknown; expected: () => unknown }

const ROWS: Row[] = [
	{
		name: 'S1: two starts of run R (the second at another step) -> the map holds the first',
		run: () => [...startsOf({ events: [FIRST, SECOND] })],
		expected: () => [['run-r', FIRST]],
	},
	{
		name: "S2: a start whose hostEvent repeats an earlier event's -> not in the map, the others are",
		run: () => [...startsOf({ events: [FIRST, EARLIER_HOST, DUPLICATE_HOST] }).keys()],
		expected: () => ['run-r', 'run-h'],
	},
	{
		name: 'S3: an end of another run with no start, an event with no run, next to one start -> that start only',
		run: () => [...startsOf({ events: [LONE_END, RUNLESS, FIRST, END_OF_R] })],
		expected: () => [['run-r', FIRST]],
	},
	{
		name: 'O1: an event whose run has a start -> that start',
		run: () => startOf({ starts: new Map([['run-r', FIRST]]), event: END_OF_R }),
		expected: () => FIRST,
	},
	{
		name: "O2: an event with no run, starts holding the key 'undefined' -> undefined (the run-bearing event still finds its start)",
		run: () => {
			const starts = new Map([
				['undefined', SECOND],
				['run-r', FIRST],
			])
			return [startOf({ starts, event: RUNLESS }), startOf({ starts, event: END_OF_R })]
		},
		expected: () => [undefined, FIRST],
	},
	{
		name: 'O3: an event whose run has no start -> undefined (the run-bearing event still finds its start)',
		run: () => {
			const starts = new Map([['run-r', FIRST]])
			return [startOf({ starts, event: LONE_END }), startOf({ starts, event: END_OF_R })]
		},
		expected: () => [undefined, FIRST],
	},
]

describe('the start of a run, read once', () => {
	it.each(ROWS)('$name', ({ run, expected }) => {
		expect(run()).toEqual(expected())
	})
})
