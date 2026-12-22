/**
 * `pairedKeyOf`, `withStartKey` and `startsByRun` (RND-1 D3, rows P1-P7): the one reader of an end's step, round and
 * attempt: the event's own number, else its start's; a field that holds no number on either side is absent.
 */
import { eventOf } from '../../../test/report-events.ts'
import { pairedKeyOf, startsByRun, withStartKey } from './paired-key.ts'

import { describe, expect, it } from 'vitest'

import type { LotEvent } from './event.types.ts'

const AT = '2026-12-01T09:00:00.000Z'

/** An end of run `run-1` with `fields`. */
function endOf(fields: Record<string, unknown> = {}): LotEvent {
	return eventOf({
		id: 'ev-end',
		at: AT,
		kind: 'station.end',
		run: 'run-1',
		station: 'reviewer',
		...fields,
	})
}

/** The start of run `run-1` with `fields`. */
function startOf(fields: Record<string, unknown> = {}): LotEvent {
	return eventOf({
		id: 'run-1',
		at: AT,
		kind: 'station.start',
		run: 'run-1',
		station: 'reviewer',
		...fields,
	})
}

type Row = { name: string; run: () => unknown; expected: unknown }

const ROWS: Row[] = [
	{
		name: 'P1: an event with its three fields keeps its own, whatever its start holds',
		run: () =>
			pairedKeyOf({
				event: endOf({ step: 1, round: 2, attempt: 3 }),
				start: startOf({ step: 4, round: 5, attempt: 6 }),
			}),
		expected: { step: 1, round: 2, attempt: 3 },
	},
	{
		name: 'P2: an event with a round only takes its start’s step and attempt',
		run: () =>
			pairedKeyOf({
				event: endOf({ round: 2 }),
				start: startOf({ step: 4, round: 5, attempt: 6 }),
			}),
		expected: { step: 4, round: 2, attempt: 6 },
	},
	{
		name: 'P3: an event with none takes its start’s round, and only that',
		run: () => pairedKeyOf({ event: endOf(), start: startOf({ round: 3 }) }),
		expected: { round: 3 },
	},
	{
		name: 'P5: a start’s round that is no number is ignored',
		run: () => pairedKeyOf({ event: endOf(), start: startOf({ round: '3', step: 2 }) }),
		expected: { step: 2 },
	},
	{
		name: 'P5b: an event’s own round that is no number (a hand-edited "3") takes the start’s number',
		run: () => pairedKeyOf({ event: endOf({ round: '3' }), start: startOf({ round: 5 }) }),
		expected: { round: 5 },
	},
	{
		name: 'P6: withStartKey is the end with the start’s step, round and attempt it lacks',
		run: () =>
			withStartKey({
				end: endOf({ verdict: 'approve', round: 2 }),
				start: startOf({ step: 4, round: 5, attempt: 6 }),
			}),
		expected: endOf({ verdict: 'approve', round: 2, step: 4, attempt: 6 }),
	},
	{
		name: 'P6b: withStartKey of an end whose start holds only a round writes no step key at all',
		run: () => withStartKey({ end: endOf({ verdict: 'approve' }), start: startOf({ round: 3 }) }),
		expected: endOf({ verdict: 'approve', round: 3 }),
	},
	{
		name: 'P7: startsByRun maps the starts of the runs that have one, by run',
		run: () => {
			const map = startsByRun({
				runs: [
					{ run: 'run-1', start: startOf({ round: 3 }), end: endOf() },
					{ run: 'run-2', start: undefined, end: endOf({ run: 'run-2' }) },
				],
			})
			return [...map.entries()]
		},
		expected: [['run-1', startOf({ round: 3 })]],
	},
]

describe('the paired key of an end (RND-1 D3)', () => {
	it.each(ROWS)('$name', ({ run, expected }) => {
		expect(run()).toStrictEqual(expected)
	})
})
