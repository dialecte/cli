/**
 * `lotSessionOf`, what it counts (CB1 section 3.2): the events after the last session start, the steps and review
 * rounds driven, the stations ended, and when the session is due. Pure: events as arrays, in `readEvents` order.
 */
import {
	sessionEvent,
	sessionStart,
	sessionTimeOf,
	stationEnd,
	stationStart,
} from '../../../test/lot-session-events.ts'
import { lotSessionOf } from './lot-session.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusSession } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LotEvent } from '../events/event.types.ts'
import type { SessionBudget } from './lot-session.types.ts'

/** The fields these tables compare: the counts, the boundary, the due state. */
function countsOf(params: { session: LotStatusSession }): Record<string, unknown> {
	const { session } = params
	return {
		started: session.started,
		steps: session.steps,
		rounds: session.rounds,
		stations: session.stations,
		due: session.due,
		renew: session.renew,
		running: session.running,
	}
}

const NONE = {
	started: null,
	steps: 0,
	rounds: 0,
	stations: 0,
	due: null,
	renew: null,
	running: null,
}

type Row = {
	name: string
	events: LotEvent[]
	budget?: SessionBudget
	expected: Record<string, unknown>
}

function runRows(params: { rows: Row[] }): void {
	for (const row of params.rows)
		it(row.name, () => {
			expect(
				countsOf({
					session: lotSessionOf({
						events: row.events,
						timeline: [],
						budget: row.budget,
					}),
				}),
			).toEqual({ ...NONE, ...row.expected })
		})
}

const BOUNDARY_ROWS: Row[] = [
	{
		name: 'two session starts: only the runs ended after the last one count; started is its at and hosts',
		events: [
			sessionStart({ second: 1, hosts: ['host-a'] }),
			stationEnd({ second: 2, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({ second: 3, run: 'r2', station: 'reviewer', round: 1 }),
			sessionStart({ second: 10, hosts: ['host-b'] }),
			stationEnd({ second: 11, run: 'r3', station: 'implementer', step: 2 }),
		],
		expected: {
			started: { at: sessionTimeOf({ second: 10 }), hosts: ['host-b'] },
			steps: 1,
			stations: 1,
		},
	},
	{
		name: 'an end with the same at as the session start, after it in file order: counts',
		events: [
			sessionStart({ second: 5 }),
			stationEnd({ second: 5, run: 'r1', station: 'implementer', step: 1 }),
		],
		expected: {
			started: { at: sessionTimeOf({ second: 5 }), hosts: [] },
			steps: 1,
			stations: 1,
		},
	},
	{
		name: 'an end with the same at as the session start, before it in file order: not counted',
		events: [
			stationEnd({ second: 5, run: 'r1', station: 'implementer', step: 1 }),
			sessionStart({ second: 5 }),
		],
		expected: { started: { at: sessionTimeOf({ second: 5 }), hosts: [] } },
	},
	{
		name: 'two session starts with the same at: file order kept, the later one wins',
		events: [
			sessionStart({
				second: 1,
				hosts: ['host-a'],
				at: sessionTimeOf({ second: 5 }),
			}),
			sessionStart({
				second: 2,
				hosts: ['host-b'],
				at: sessionTimeOf({ second: 5 }),
			}),
		],
		expected: {
			started: { at: sessionTimeOf({ second: 5 }), hosts: ['host-b'] },
		},
	},
	{
		name: 'a start before the session start whose end (with no step of its own) comes after it: counts',
		events: [
			stationStart({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			sessionStart({ second: 2 }),
			stationEnd({ second: 3, run: 'r1', station: 'implementer' }),
		],
		expected: {
			started: { at: sessionTimeOf({ second: 2 }), hosts: [] },
			steps: 1,
			stations: 1,
		},
	},
]

const STEP_ROWS: Row[] = [
	{
		name: 'implementer ends at steps 1, 1, then test-writer and test-reviewer ends at step 2: 1 step, not due',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({ second: 2, run: 'r2', station: 'implementer', step: 1 }),
			stationEnd({ second: 3, run: 'r3', station: 'test-writer', step: 2 }),
			stationEnd({ second: 4, run: 'r4', station: 'test-reviewer', step: 2 }),
		],
		expected: { steps: 1, stations: 4 },
	},
	{
		name: 'then an implementer end at step 2: 2 steps, due steps',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({ second: 2, run: 'r2', station: 'implementer', step: 1 }),
			stationEnd({ second: 3, run: 'r3', station: 'test-writer', step: 2 }),
			stationEnd({ second: 4, run: 'r4', station: 'test-reviewer', step: 2 }),
			stationEnd({ second: 5, run: 'r5', station: 'implementer', step: 2 }),
		],
		expected: { steps: 2, stations: 5, due: 'steps' },
	},
	{
		name: 'an implementer end at step 2 with verdict back: sent back, not a step done',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({
				second: 2,
				run: 'r2',
				station: 'implementer',
				step: 2,
				verdict: 'back',
			}),
		],
		expected: { steps: 1, stations: 2 },
	},
	{
		name: 'an implementer end at step 2 with exit 1: not a step done, still a station',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({
				second: 2,
				run: 'r2',
				station: 'implementer',
				step: 2,
				exit: 1,
			}),
		],
		expected: { steps: 1, stations: 2 },
	},
	{
		name: 'an implementer end at step 2 with verdict failed: the walk runs it again, not a step done',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({
				second: 2,
				run: 'r2',
				station: 'implementer',
				step: 2,
				verdict: 'failed',
			}),
		],
		expected: { steps: 1, stations: 2 },
	},
	{
		name: 'a later done implementer end at step 2 after a back, an exit 1 and a limit: 2 steps, due steps',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({
				second: 2,
				run: 'r2',
				station: 'implementer',
				step: 2,
				verdict: 'back',
			}),
			stationEnd({
				second: 3,
				run: 'r3',
				station: 'implementer',
				step: 2,
				exit: 1,
			}),
			stationEnd({
				second: 4,
				run: 'r4',
				station: 'implementer',
				step: 2,
				verdict: 'limit',
			}),
			stationEnd({ second: 5, run: 'r5', station: 'implementer', step: 2 }),
		],
		expected: { steps: 2, stations: 5, due: 'steps' },
	},
	{
		name: 'an implementer end with no step whose start carries step 2: counts as step 2, beside step 1',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationStart({ second: 2, run: 'r2', station: 'implementer', step: 2 }),
			stationEnd({ second: 3, run: 'r2', station: 'implementer' }),
		],
		expected: { steps: 2, stations: 2, due: 'steps' },
	},
	{
		name: 'a duplicate end (the same host event twice): counted once',
		events: [
			stationEnd({
				second: 1,
				run: 'r1',
				station: 'implementer',
				step: 1,
				hostEvent: 'he-1',
			}),
			stationEnd({
				second: 2,
				run: 'r2',
				station: 'implementer',
				step: 1,
				hostEvent: 'he-1',
			}),
		],
		expected: { steps: 1, stations: 1 },
	},
	{
		name: 'a second end of the same run with no host event (the retry form): counted once',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({ second: 2, run: 'r1', station: 'implementer', step: 1 }),
		],
		expected: { steps: 1, stations: 1 },
	},
	{
		name: 'a start with no end: not counted',
		events: [stationStart({ second: 1, run: 'r1', station: 'implementer', step: 1 })],
		expected: {},
	},
]

const ROUND_ROWS: Row[] = [
	{
		name: 'reviewer round 1, fixer round 1, reviewer round 2, an independent reviewer, a fixer with no round: 2 rounds, due rounds, 0 steps',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'reviewer', round: 1 }),
			stationEnd({ second: 2, run: 'r2', station: 'fixer', round: 1 }),
			stationEnd({ second: 3, run: 'r3', station: 'reviewer', round: 2 }),
			stationEnd({
				second: 4,
				run: 'r4',
				station: 'independent-reviewer',
				round: 3,
			}),
			stationEnd({ second: 5, run: 'r5', station: 'fixer' }),
		],
		expected: { rounds: 2, stations: 5, due: 'rounds' },
	},
	{
		name: 'an adjudicator end at round 3 beside reviewer round 1: 2 rounds',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'reviewer', round: 1 }),
			stationEnd({ second: 2, run: 'r2', station: 'adjudicator', round: 3 }),
		],
		expected: { rounds: 2, stations: 2, due: 'rounds' },
	},
]

const DUE_ROWS: Row[] = [
	{
		name: 'steps and rounds both at the budget: due steps',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({ second: 2, run: 'r2', station: 'implementer', step: 2 }),
			stationEnd({ second: 3, run: 'r3', station: 'reviewer', round: 1 }),
			stationEnd({ second: 4, run: 'r4', station: 'reviewer', round: 2 }),
		],
		expected: { steps: 2, rounds: 2, stations: 4, due: 'steps' },
	},
	{
		name: 'a budget of 3 steps and 1 round: 2 steps is not due, 1 round is due rounds',
		events: [
			stationEnd({ second: 1, run: 'r1', station: 'implementer', step: 1 }),
			stationEnd({ second: 2, run: 'r2', station: 'implementer', step: 2 }),
			stationEnd({ second: 3, run: 'r3', station: 'reviewer', round: 1 }),
		],
		budget: { steps: 3, rounds: 1 },
		expected: { steps: 2, rounds: 1, stations: 3, due: 'rounds' },
	},
]

describe('lotSessionOf, no event', () => {
	it('started null, nothing counted, no tokens, the default budget, not due, no renew, nothing running', () => {
		expect(lotSessionOf({ events: [], timeline: [] })).toEqual({
			...NONE,
			tokens: { value: null, exact: false, notExact: 0, stations: 0 },
			budget: { steps: 2, rounds: 2 },
		})
	})

	it('an event of another kind in the lot is no station and no boundary', () => {
		expect(
			countsOf({
				session: lotSessionOf({
					events: [
						sessionEvent({
							second: 1,
							kind: 'scope.changed',
							op: 'add',
							paths: [],
						}),
					],
					timeline: [],
				}),
			}),
		).toEqual(NONE)
	})
})

describe('lotSessionOf, the session boundary', () => {
	runRows({ rows: BOUNDARY_ROWS })
})

describe('lotSessionOf, steps driven', () => {
	runRows({ rows: STEP_ROWS })
})

describe('lotSessionOf, review rounds driven', () => {
	runRows({ rows: ROUND_ROWS })
})

describe('lotSessionOf, due', () => {
	runRows({ rows: DUE_ROWS })
})
