import { eventOf, timeOf } from '../../../test/report-events.ts'
import { lastEditUnproven } from './last-edit-unproven.ts'

import { describe, expect, it } from 'vitest'

import type { LotEvent } from '../events/event.types.ts'

const WORKTREE = '/work/lot'
const END_STATE = 'state-at-the-end'

/** A station event of the run `run`, at the clock time `at`. */
function stationEvent(params: {
	at: string
	kind: 'station.start' | 'station.end'
	run: string
	station: string
	fields?: Record<string, unknown>
}): LotEvent {
	const { at, kind, run, station, fields } = params
	return eventOf({
		id: `${run}-${kind}`,
		at: timeOf(at),
		kind,
		run,
		station,
		...(kind === 'station.end' && { stateHash: END_STATE }),
		...fields,
	})
}

/** The end of a `tdd green` of the worktree: passing and whole unless `fields` say otherwise. */
function green(params: { at: string; fields?: Record<string, unknown> }): LotEvent {
	const { at, fields } = params
	return eventOf({
		id: `green-${at}`,
		at: timeOf(at),
		kind: 'step.end',
		by: 'cli',
		step: 'tdd-green',
		worktree: WORKTREE,
		throwaway: false,
		exit: 0,
		stateHash: END_STATE,
		...fields,
	})
}

const START = stationEvent({
	at: '10:00',
	kind: 'station.start',
	run: 'implementer-1',
	station: 'implementer',
})
const END = stationEvent({
	at: '10:10',
	kind: 'station.end',
	run: 'implementer-1',
	station: 'implementer',
})
const NEXT_START = stationEvent({
	at: '10:20',
	kind: 'station.start',
	run: 'test-writer-2',
	station: 'test-writer',
})
const FIXER_END = stationEvent({
	at: '10:10',
	kind: 'station.end',
	run: 'fixer-1',
	station: 'fixer',
})
const STRONG_END = stationEvent({
	at: '10:10',
	kind: 'station.end',
	run: 'strong-1',
	station: 'implementer-strong',
})
const SECOND_RUN = [
	stationEvent({
		at: '10:30',
		kind: 'station.start',
		run: 'implementer-2',
		station: 'implementer',
	}),
	stationEvent({ at: '10:40', kind: 'station.end', run: 'implementer-2', station: 'implementer' }),
	green({ at: '10:50' }),
]

const CASES: Array<{ title: string; events: LotEvent[]; unproven: LotEvent | undefined }> = [
	{ title: 'no implementer or fixer has ended', events: [START], unproven: undefined },
	{
		title: 'a fixer ended with no green',
		events: [{ ...START, station: 'fixer', run: 'fixer-1' }, FIXER_END],
		unproven: FIXER_END,
	},
	{
		title: 'a strong implementer ended with no green',
		events: [{ ...START, station: 'implementer-strong', run: 'strong-1' }, STRONG_END],
		unproven: STRONG_END,
	},
	{
		title: 'a passing whole green after the end',
		events: [START, END, green({ at: '10:15', fields: { stateHash: 'a-later-state' } })],
		unproven: undefined,
	},
	{
		title: 'an end with verdict back, then a passing whole green',
		events: [START, { ...END, verdict: 'back' }, green({ at: '10:15' })],
		unproven: undefined,
	},
	{
		title: 'an end with exit 1, then a passing whole green',
		events: [START, { ...END, exit: 1 }, green({ at: '10:15' })],
		unproven: undefined,
	},
	{
		title: 'an unproven run, then a second implementer that is proved',
		events: [START, END, NEXT_START, ...SECOND_RUN],
		unproven: undefined,
	},
	{
		title: 'a green inside the run at the state the end handed over',
		events: [START, green({ at: '10:05' }), END],
		unproven: undefined,
	},
	{
		title: 'a green inside the run at another state',
		events: [START, green({ at: '10:05', fields: { stateHash: 'an-earlier-state' } }), END],
		unproven: END,
	},
	{
		title: 'a passing green, then a failing one, before the next edit station',
		events: [START, END, green({ at: '10:12' }), green({ at: '10:14', fields: { exit: 1 } })],
		unproven: END,
	},
	{
		title: 'a green only after the next edit station started',
		events: [START, END, NEXT_START, green({ at: '10:25' })],
		unproven: END,
	},
	{
		title: 'a passing green in a review throwaway alone',
		events: [START, END, green({ at: '10:15', fields: { throwaway: true } })],
		unproven: END,
	},
	{
		title: 'a passing green that named a file alone',
		events: [START, END, green({ at: '10:15', fields: { narrowed: true } })],
		unproven: END,
	},
	{
		title: 'a passing green of another worktree alone',
		events: [START, END, green({ at: '10:15', fields: { worktree: '/work/other' } })],
		unproven: END,
	},
]

/** `run()`'s answer, its failure an assertion's. */
async function asserted<Answer>(run: () => Answer): Promise<Answer | undefined> {
	let answer: Answer | undefined

	await expect(
		Promise.resolve().then(() => {
			answer = run()
		}),
	).resolves.toBeUndefined()

	return answer
}

describe('lastEditUnproven', () => {
	it.each(CASES)('$title → the end left unproven, if any', async ({ events, unproven }) => {
		const result = await asserted(() => lastEditUnproven({ events, worktree: WORKTREE }))

		expect(result).toEqual(unproven)
	})
})
