/**
 * `primeOf`'s `attempt` (CB1 section 5.3.1, step 2 row 2): the running start's own recorded attempt, else 1 plus the
 * ended runs of the same station at the same position (an end takes its start's position); the independent fixer counts
 * only after the last independent review's end; null for every other kind of answer.
 */
import { sessionEvent, stationEnd, stationStart } from '../../../test/lot-session-events.ts'
import { nextStationOf, primeParamsOf } from '../../../test/prime-fixtures.ts'
import { primeOf } from './prime.ts'

import { describe, expect, it } from 'vitest'

import type {
	LotStatusSession,
	LotStatusStation,
} from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LotEvent } from '../events/event.types.ts'

type Row = {
	name: string
	station: LotStatusStation
	events: LotEvent[]
	running?: LotStatusSession['running']
	expected: number | null
}

/** A finished run of a station: its start and its end, two seconds from `second`. */
function ran(params: {
	second: number
	run: string
	station: string
	step?: number
	round?: number
	endWithoutPosition?: boolean
}): LotEvent[] {
	const { endWithoutPosition, ...position } = params
	const end = endWithoutPosition
		? { second: params.second + 1, run: params.run, station: params.station }
		: { ...position, second: params.second + 1 }
	return [stationStart(position), stationEnd(end)]
}

const RUNNING_REVIEWER = nextStationOf({
	kind: 'running',
	station: 'reviewer',
	round: 1,
})
const RUN_9 = {
	run: 'run-9',
	station: 'reviewer',
	at: '2026-11-30T10:00:40.000Z',
}

const ROWS: Row[] = [
	{
		name: 'implementer step 2 ended twice (once with its step on the start only) and the test-writer of step 2 once -> implementer attempt 3',
		station: nextStationOf({ station: 'implementer', step: 2 }),
		events: [
			...ran({
				second: 1,
				run: 'run-1',
				station: 'implementer',
				step: 2,
				endWithoutPosition: true,
			}),
			...ran({ second: 3, run: 'run-2', station: 'implementer', step: 2 }),
			...ran({ second: 5, run: 'run-3', station: 'test-writer', step: 2 }),
			...ran({ second: 7, run: 'run-4', station: 'implementer', step: 1 }),
		],
		expected: 3,
	},
	{
		name: 'a running start with attempt 4 -> 4',
		station: RUNNING_REVIEWER,
		running: RUN_9,
		events: [
			sessionEvent({
				second: 40,
				kind: 'station.start',
				run: 'run-9',
				station: 'reviewer',
				round: 1,
				attempt: 4,
			}),
		],
		expected: 4,
	},
	{
		name: 'a running start with no attempt, one ended reviewer of the same round -> 2',
		station: RUNNING_REVIEWER,
		running: RUN_9,
		events: [
			...ran({ second: 1, run: 'run-1', station: 'reviewer', round: 1 }),
			...ran({ second: 3, run: 'run-2', station: 'reviewer', round: 2 }),
			stationStart({ second: 40, run: 'run-9', station: 'reviewer', round: 1 }),
		],
		expected: 2,
	},
	{
		name: 'an independent fixer ended once before the last independent review and once after -> its next attempt 2',
		station: nextStationOf({ station: 'fixer' }),
		events: [
			...ran({ second: 1, run: 'run-1', station: 'fixer' }),
			...ran({ second: 3, run: 'run-2', station: 'independent-reviewer' }),
			...ran({ second: 5, run: 'run-3', station: 'fixer' }),
		],
		expected: 2,
	},
	{
		name: 'an independent fixer ended only before the last independent review -> attempt 1',
		station: nextStationOf({ station: 'fixer' }),
		events: [
			...ran({ second: 1, run: 'run-1', station: 'fixer' }),
			...ran({ second: 3, run: 'run-2', station: 'independent-reviewer' }),
		],
		expected: 1,
	},
	{
		name: 'the independent reviewer ended once before -> attempt 2',
		station: nextStationOf({ station: 'independent-reviewer' }),
		events: ran({ second: 1, run: 'run-1', station: 'independent-reviewer' }),
		expected: 2,
	},
	{
		name: 'a reviewer of round 2 with a reviewer of round 1 ended -> attempt 1 (another position)',
		station: nextStationOf({ station: 'reviewer', round: 2 }),
		events: ran({ second: 1, run: 'run-1', station: 'reviewer', round: 1 }),
		expected: 1,
	},
	{
		name: 'a check -> null',
		station: nextStationOf({ kind: 'check', check: 'tdd-red', step: 2 }),
		events: ran({ second: 1, run: 'run-1', station: 'test-writer', step: 2 }),
		expected: null,
	},
	{
		name: 'a snapshot to take -> null',
		station: nextStationOf({ kind: 'snapshot', round: 1 }),
		events: [],
		expected: null,
	},
]

describe('primeOf, the attempt', () => {
	for (const row of ROWS)
		it(row.name, () => {
			const params = primeParamsOf({
				status: { station: row.station },
				records: { events: row.events },
				session: { running: row.running ?? null },
			})

			expect(primeOf(params).attempt).toBe(row.expected)
		})

	it('a lot with no walk answer (simulated) -> null', () => {
		expect(primeOf(primeParamsOf({ station: null })).attempt).toBeNull()
	})
})
