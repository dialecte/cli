/**
 * `primeOf`'s `previous` (CB1 section 5.3.1, step 2 rows 3 to 5): the records of the last session that holds any event
 * beside a session start, every record when no session start is recorded, cut to the last 40 with a first entry that
 * counts the rest.
 */
import {
	renewDue,
	sessionEvent,
	sessionStart,
	sessionTimeOf,
	stationEnd,
	stationStart,
} from '../../../test/lot-session-events.ts'
import { primeParamsOf } from '../../../test/prime-fixtures.ts'
import { answerOf, questionOf, transitionOf } from '../../../test/store-records.ts'
import { primeLines, primeOf } from './prime.ts'

import { describe, expect, it } from 'vitest'

import type { LotEvent } from '../events/event.types.ts'
import type { AnswerRecord, Transition } from '../store/store.types.ts'

function at(second: number): string {
	return sessionTimeOf({ second })
}

/** A finished test-writer run of `step`, ended at `second`. */
function written(params: { second: number; step: number }): LotEvent[] {
	const run = `run-${params.step}`
	return [
		stationStart({ second: params.second - 1, run, station: 'test-writer', step: params.step }),
		stationEnd({ second: params.second, run, station: 'test-writer', step: params.step, exit: 0 }),
	]
}

type Row = {
	name: string
	events: LotEvent[]
	answers?: AnswerRecord[]
	transitions?: Transition[]
	from: string | null
	entries: Array<{ at: string; text: string }>
}

const ROWS: Row[] = [
	{
		name: 'no session start recorded -> from null, every record of the lot',
		events: [...written({ second: 2, step: 1 }), ...written({ second: 4, step: 2 })],
		from: null,
		entries: [
			{ at: at(2), text: 'test-writer step 1 exit 0' },
			{ at: at(4), text: 'test-writer step 2 exit 0' },
		],
	},
	{
		name: 'records before the last session start are left out when records follow it',
		events: [
			...written({ second: 2, step: 1 }),
			sessionStart({ second: 3 }),
			...written({ second: 5, step: 2 }),
		],
		from: at(3),
		entries: [{ at: at(5), text: 'test-writer step 2 exit 0' }],
	},
	{
		name: 'a session start with nothing after it, after a renewed session -> the renewed session, its renew entry included',
		events: [
			sessionStart({ second: 1 }),
			...written({ second: 3, step: 1 }),
			renewDue({ second: 4, reason: 'budget' }),
			sessionStart({ second: 5 }),
		],
		from: at(1),
		entries: [
			{ at: at(3), text: 'test-writer step 1 exit 0' },
			{ at: at(4), text: 'renew due (budget)' },
		],
	},
	{
		name: 'the last session start followed only by an answer and a question transition -> previous is still the session before it',
		events: [
			sessionStart({ second: 1 }),
			...written({ second: 3, step: 1 }),
			sessionStart({ second: 5 }),
		],
		answers: [{ ...answerOf(1), at: at(6) }],
		transitions: [transitionOf({ seq: 2, kind: 'question', at: at(7), question: questionOf(2) })],
		from: at(1),
		entries: [{ at: at(3), text: 'test-writer step 1 exit 0' }],
	},
	{
		name: 'a round end with a verdict prints the verdict, an independent reviewer with neither verdict nor exit prints bare',
		events: [
			sessionStart({ second: 1 }),
			stationStart({ second: 2, run: 'run-r', station: 'reviewer', round: 1 }),
			stationEnd({ second: 3, run: 'run-r', station: 'reviewer', round: 1, verdict: 'approve' }),
			stationStart({ second: 4, run: 'run-i', station: 'independent-reviewer' }),
			stationEnd({ second: 5, run: 'run-i', station: 'independent-reviewer' }),
		],
		from: at(1),
		entries: [
			{ at: at(3), text: 'reviewer round 1 approve' },
			{ at: at(5), text: 'independent-reviewer' },
		],
	},
	{
		name: 'a session start with nothing after it as the first session -> from the lot start, every record before it',
		events: [...written({ second: 2, step: 1 }), sessionStart({ second: 3 })],
		from: null,
		entries: [{ at: at(2), text: 'test-writer step 1 exit 0' }],
	},
]

/** The size of a list of entries and the entries at its two ends. */
function summaryOf(entries: ReadonlyArray<{ at: string; text: string }>) {
	return { count: entries.length, first: entries[0], second: entries[1], last: entries.at(-1) }
}

describe('primeOf, previous', () => {
	for (const row of ROWS)
		it(row.name, () => {
			const params = primeParamsOf({
				records: { events: row.events, answers: row.answers, transitions: row.transitions },
			})

			expect(primeOf(params).previous).toEqual({ from: row.from, entries: row.entries })
		})

	it('no session start: the text says since the lot start', () => {
		const params = primeParamsOf({ records: { events: written({ second: 2, step: 1 }) } })

		expect(
			primeLines({ prime: primeOf(params), status: params.status }).filter((line) =>
				line.startsWith('since '),
			),
		).toEqual(["since the lot's start:"])
	})

	it('45 entries -> the last 40 behind a first entry counting the 5 earlier ones', () => {
		const events = Array.from({ length: 45 }, (_, index) =>
			sessionEvent({
				second: index + 1,
				kind: 'scope.changed',
				by: 'cli',
				op: 'add',
				paths: [`p${index + 1}`],
			}),
		)

		const params = primeParamsOf({ records: { events } })

		expect(summaryOf(primeOf(params).previous.entries)).toEqual({
			count: 41,
			first: { at: at(6), text: '… 5 earlier' },
			second: { at: at(6), text: 'scope add p6' },
			last: { at: at(45), text: 'scope add p45' },
		})
	})
})
