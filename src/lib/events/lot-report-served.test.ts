/** The served model and the cost index in the report's model (OBU-1, D1 to D3); the model names are made up. */
import { LOT_WORKTREE } from '../../../test/report-events.constants.ts'
import { runsOf, stationRun, timeOf } from '../../../test/report-events.ts'
import { buildLotReport, summarizeStationRuns } from './lot-report.ts'

import { describe, expect, it } from 'vitest'

import type { LotEvent } from './event.types.ts'
import type {
	LotReport,
	StationRow,
	StationRunRow,
	StationRunsSummary,
} from './lot-report.types.ts'
import type { ServedWord } from './served-model.types.ts'
import type { LotTokenTotal, StationTokenTotal } from './token-totals.types.ts'

/** The report's shapes with the fields OBU-1 adds, read through casts. */
type ServedRunRow = StationRunRow & {
	servedModel: string | null
	served: ServedWord
	costIndex: StationTokenTotal
}
type IndexedSummary = StationRunsSummary & { costIndex: LotTokenTotal }
type IndexedTotals = LotReport['totals'] & { costIndex: LotTokenTotal }
type IndexedStationRow = StationRow & { costIndex: StationTokenTotal }

/** 520 tokens cost: 2080 at the weight of `standard`. */
const PARTS = { input: 100, output: 20, cacheRead: 3000, cacheWrite: 400 }

const SERVED_NAME = 'maker-alpha-5-6'

const UNKNOWN: StationTokenTotal = { value: null, exactness: 'unknown' }

/** What a command run's start sets. */
const COMMAND_START = { executor: 'command', model: 'alpha', tier: 'standard' }

/** The end of a run the runner made, its token counts exact unless said. */
function endOf(params: {
	model?: string
	tokenExactness?: 'exact' | 'atLeast'
}): Record<string, unknown> {
	return {
		tokens: PARTS,
		...(params.model !== undefined && { model: params.model }),
		runner: {
			session: 'session-r-1',
			agent: 'agent-a',
			processStarted: 'started',
			tokenExactness: params.tokenExactness ?? 'exact',
		},
	}
}

/** A run of a station from 10:00 to 10:06: by default a command run served as asked. */
function runEvents(params: {
	run: string
	station?: string
	startFields?: Record<string, unknown>
	endFields?: Record<string, unknown>
}): LotEvent[] {
	return stationRun({
		run: params.run,
		station: params.station ?? 'implementer',
		start: '10:00',
		end: '10:06',
		startFields: params.startFields ?? COMMAND_START,
		endFields: params.endFields ?? endOf({ model: SERVED_NAME }),
	})
}

/** A run typed by a host: nothing of its end's model counts as served. */
function hostEvents(params: { run: string; station?: string }): LotEvent[] {
	return runEvents({ ...params, startFields: { ...COMMAND_START, executor: 'host' } })
}

function summaryOf(params: { events: LotEvent[] }): IndexedSummary {
	const stationRuns = runsOf({ events: params.events, kindPrefix: 'station' })
	return summarizeStationRuns({ stationRuns, terminal: false }) as IndexedSummary
}

/** The report of a working lot holding the events given. */
function reportOf(params: { events: LotEvent[] }): LotReport {
	return buildLotReport({
		now: timeOf('12:00'),
		identity: {
			name: '0171-scl-subscribe',
			state: 'working',
			feature: 'dataflow-subscribe',
			effort: 'high',
			steps: 1,
			created: timeOf('10:00'),
			worktree: LOT_WORKTREE,
		},
		transitions: [{ at: timeOf('10:00'), to: 'working' }],
		questions: [],
		events: params.events,
		damaged: 0,
		unknownKinds: 0,
		ledger: [],
		roundFolders: [],
		records: [],
		goneWorktrees: [],
		mutationRuns: [],
		claimedByGreenAlone: false,
	})
}

type RunRow = {
	name: string
	events: LotEvent[]
	expected: Pick<ServedRunRow, 'model' | 'servedModel' | 'served' | 'costIndex'>
}

/** A row expecting no cost index. */
function unpriced(params: {
	model: string | null
	servedModel: string | null
	served: ServedWord
}): RunRow['expected'] {
	return { ...params, costIndex: UNKNOWN }
}

const RUN_ROWS: RunRow[] = [
	{
		name: 'a command run served as asked -> the set model, the served one, asked, its index',
		events: runEvents({ run: 'a' }),
		expected: {
			model: 'alpha',
			servedModel: SERVED_NAME,
			served: 'asked',
			costIndex: { value: 2080, exactness: 'exact' },
		},
	},
	{
		name: 'a command run whose token counts are a lower bound -> its index at least',
		events: runEvents({
			run: 'a',
			endFields: endOf({ model: SERVED_NAME, tokenExactness: 'atLeast' }),
		}),
		expected: {
			model: 'alpha',
			servedModel: SERVED_NAME,
			served: 'asked',
			costIndex: { value: 2080, exactness: 'atLeast' },
		},
	},
	{
		name: 'a command run served by another model -> other, no index',
		events: runEvents({ run: 'a', endFields: endOf({ model: 'maker-gamma-5-5' }) }),
		expected: unpriced({ model: 'alpha', servedModel: 'maker-gamma-5-5', served: 'other' }),
	},
	{
		name: 'a host run -> no served model, unknown, no index',
		events: hostEvents({ run: 'a' }),
		expected: unpriced({ model: 'alpha', servedModel: null, served: 'unknown' }),
	},
	{
		name: 'a run whose start names no executor -> no served model, unknown, no index',
		events: runEvents({ run: 'a', startFields: { model: 'alpha', tier: 'standard' } }),
		expected: unpriced({ model: 'alpha', servedModel: null, served: 'unknown' }),
	},
	{
		name: 'a command run started without a model -> the served one is known, its word unknown, no index',
		events: runEvents({ run: 'a', startFields: { executor: 'command', tier: 'standard' } }),
		expected: unpriced({ model: SERVED_NAME, servedModel: SERVED_NAME, served: 'unknown' }),
	},
	{
		name: 'a command run whose end names no model -> no served model, unknown, no index',
		events: runEvents({ run: 'a', endFields: endOf({}) }),
		expected: unpriced({ model: 'alpha', servedModel: null, served: 'unknown' }),
	},
	{
		name: 'a command run without an end -> no served model, unknown, no index',
		events: stationRun({
			run: 'a',
			station: 'implementer',
			start: '10:00',
			end: null,
			startFields: COMMAND_START,
		}),
		expected: unpriced({ model: 'alpha', servedModel: null, served: 'unknown' }),
	},
]

describe('summarizeStationRuns: the served model and the cost index of a run', () => {
	for (const row of RUN_ROWS)
		it(row.name, () => {
			const run = summaryOf({ events: row.events }).runs[0] as ServedRunRow | undefined

			expect({
				model: run?.model,
				servedModel: run?.servedModel,
				served: run?.served,
				costIndex: run?.costIndex,
			}).toEqual(row.expected)
		})
})

type LotRow = {
	name: string
	events: LotEvent[]
	expected: LotTokenTotal
}

const LOT_ROWS: LotRow[] = [
	{
		name: 'two exact runs -> their sum, exact',
		events: [...runEvents({ run: 'a' }), ...runEvents({ run: 'b' })],
		expected: { value: 4160, exact: true, notExact: 0, stations: 2 },
	},
	{
		name: 'an exact run and a run without an index -> a lower bound, 1 of 2 not exact',
		events: [...runEvents({ run: 'a' }), ...hostEvents({ run: 'b' })],
		expected: { value: 2080, exact: false, notExact: 1, stations: 2 },
	},
	{
		name: 'an exact run and a run whose index is at least -> their sum, 1 of 2 not exact',
		events: [
			...runEvents({ run: 'a' }),
			...runEvents({
				run: 'b',
				endFields: endOf({ model: SERVED_NAME, tokenExactness: 'atLeast' }),
			}),
		],
		expected: { value: 4160, exact: false, notExact: 1, stations: 2 },
	},
	{
		name: 'no run with an index -> null, not 0',
		events: hostEvents({ run: 'a' }),
		expected: { value: null, exact: false, notExact: 1, stations: 1 },
	},
	{
		name: 'no run -> null',
		events: [],
		expected: { value: null, exact: false, notExact: 0, stations: 0 },
	},
]

describe('summarizeStationRuns: the cost index of the lot', () => {
	for (const row of LOT_ROWS)
		it(row.name, () => {
			expect(summaryOf({ events: row.events }).costIndex).toEqual(row.expected)
		})

	it("the report's totals hold the lot's index", () => {
		const events = [...runEvents({ run: 'a' }), ...hostEvents({ run: 'b' })]

		const totals = reportOf({ events }).totals as IndexedTotals

		expect(totals.costIndex).toEqual({
			value: 2080,
			exact: false,
			notExact: 1,
			stations: 2,
		})
	})
})

type StationIndexRow = {
	name: string
	events: LotEvent[]
	stations: { station: string; costIndex: StationTokenTotal }[]
}

const STATION_INDEX_ROWS: StationIndexRow[] = [
	{
		name: 'two exact runs of one station beside one of another -> each station sums its own',
		events: [
			...runEvents({ run: 'a' }),
			...runEvents({ run: 'b' }),
			...runEvents({ run: 'c', station: 'reviewer' }),
		],
		stations: [
			{ station: 'implementer', costIndex: { value: 4160, exactness: 'exact' } },
			{ station: 'reviewer', costIndex: { value: 2080, exactness: 'exact' } },
		],
	},
	{
		name: 'an exact run and a run without an index -> at least',
		events: [...runEvents({ run: 'a' }), ...hostEvents({ run: 'b' })],
		stations: [{ station: 'implementer', costIndex: { value: 2080, exactness: 'atLeast' } }],
	},
	{
		name: 'no run of the station with an index -> unknown',
		events: hostEvents({ run: 'a' }),
		stations: [{ station: 'implementer', costIndex: UNKNOWN }],
	},
]

describe('buildLotReport: the cost index of a station', () => {
	for (const row of STATION_INDEX_ROWS)
		it(row.name, () => {
			const rows = reportOf({ events: row.events }).stations as IndexedStationRow[]
			const stations = rows.map((station) => ({
				station: station.station,
				costIndex: station.costIndex,
			}))

			expect(stations).toEqual(row.stations)
		})
})
