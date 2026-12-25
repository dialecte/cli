/**
 * `dialecte lot station <lot> end --run <run>` reads the start of its run as every other reader does (RND-1F rows E1-E5):
 * the first start whose `run` is that run. Hand-edited logs only: every start the cli writes has `run` equal to its `id`.
 * Each row appends the start alone, then ends the run through the verb.
 */
import { appendLotEvents } from '../../test/lot-report-workspace.ts'
import { eventOf } from '../../test/report-events.ts'
import { END_KINDS } from '../../test/station-end-key.constants.ts'
import { callIn, endKeyLot, endKeysOf, endWords, keyedRun } from '../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { STATION_VERB } from '../lib/review-rounds/review-rounds.constants.ts'
import { STATION_REFUSALS } from './lot-station.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotEvent } from '../lib/events/event.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const [KIND] = END_KINDS
const EARLIER = '2026-12-02T09:00:00.000Z'
const LATER = '2026-12-02T09:30:00.000Z'

/** A start of `KIND`'s station alone (`keyedRun(...)[0]`), whole: `run` is its id unless `fields` say otherwise. */
function startOf(params: { id: string; at?: string; fields?: Record<string, unknown> }): LotEvent {
	return keyedRun({
		run: params.id,
		station: KIND.station,
		start: { step: 2, ...params.fields },
		end: {},
		startAt: params.at ?? EARLIER,
	})[0]
}

/** The line the verb refuses with when no start answers to `run`. */
function unknownLine(params: { run: string; lot: string }): string {
	return fillMessage({
		template: STATION_REFUSALS.runUnknown,
		values: { verb: STATION_VERB, run: params.run, lot: params.lot },
	})
}

type Row = {
	name: string
	given: () => { events: LotEvent[]; run: string }
	expected: () => { refused: boolean; keys: Record<string, number>[] }
}

const WRITTEN_AT_STEP_2 = { refused: false, keys: [{ step: 2 }] }
const REFUSED = { refused: true, keys: [] }

const ROWS: Row[] = [
	{
		name: 'E1: a start with no run field, end --run <its id> -> runUnknown, nothing written',
		given: () => ({
			events: [startOf({ id: 'ev-norun', fields: { run: undefined } })],
			run: 'ev-norun',
		}),
		expected: () => REFUSED,
	},
	{
		name: "E2: a start of id I and run R, end --run R -> written with that start's key",
		given: () => ({
			events: [startOf({ id: 'ev-id', fields: { run: 'run-r' } })],
			run: 'run-r',
		}),
		expected: () => WRITTEN_AT_STEP_2,
	},
	{
		name: 'E2b: the same start, end --run I -> runUnknown, nothing written',
		given: () => ({
			events: [startOf({ id: 'ev-id', fields: { run: 'run-r' } })],
			run: 'ev-id',
		}),
		expected: () => REFUSED,
	},
	{
		name: 'E3: start A (run B, step 1) before start B (id B, step 2), end --run B -> written with step 1',
		given: () => ({
			events: [
				startOf({ id: 'ev-a', fields: { run: 'run-b', step: 1 } }),
				startOf({ id: 'run-b', at: LATER, fields: { run: 'run-b', step: 2 } }),
			],
			run: 'run-b',
		}),
		expected: () => ({ refused: false, keys: [{ step: 1 }] }),
	},
	{
		name: "E4: a start whose hostEvent repeats an earlier event's, end --run <its id> -> runUnknown",
		given: () => ({
			events: [
				startOf({ id: 'run-h', fields: { run: 'run-h', hostEvent: 'h-1' } }),
				startOf({ id: 'run-dup', at: LATER, fields: { run: 'run-dup', hostEvent: 'h-1' } }),
			],
			run: 'run-dup',
		}),
		expected: () => REFUSED,
	},
	{
		name: 'E5: a step.start run id, end --run <that id> -> runUnknown',
		given: () => ({
			events: [
				eventOf({
					id: 'run-step',
					at: EARLIER,
					kind: 'step.start',
					by: 'cli',
					run: 'run-step',
					step: 'gate-fast',
					heavy: false,
					worktree: '/work/tree',
					throwaway: false,
				}),
			],
			run: 'run-step',
		}),
		expected: () => REFUSED,
	},
]

describe(
	'lot station end --run reads the first start of the run',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$name', ({ given, expected }) => {
			const lot = endKeyLot()
			const { events, run } = given()
			appendLotEvents({ lot, events })

			const ended = callIn({
				lot,
				words: endWords({ kind: KIND, tail: ['--run', run] }),
				hand: true,
			})

			expect({
				refused: ended.output.includes(unknownLine({ run, lot: lot.name })),
				keys: endKeysOf(lot),
			}).toEqual(expected())
		})
	},
)
