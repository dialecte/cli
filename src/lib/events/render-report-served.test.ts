/** The served model and the cost index in the report's text (OBU-1, D4); the model names are made up. */
import { LOT_WORKTREE } from '../../../test/report-events.constants.ts'
import { stationRun, timeOf } from '../../../test/report-events.ts'
import { buildLotReport } from './lot-report.ts'
import { renderLotReport } from './render-report.ts'

import { describe, expect, it } from 'vitest'

import type { LotEvent } from './event.types.ts'

/** 350k of them cost (a cache read does not): 1.4M at the weight of `standard`. */
const PARTS = { input: 100_000, output: 20_000, cacheRead: 3_000_000, cacheWrite: 230_000 }

const SERVED_NAME = 'maker-alpha-5-6'
const OTHER_NAME = 'maker-gamma-5-5'

/** What a command run's start sets. */
const COMMAND_START = { executor: 'command', model: 'alpha', tier: 'standard' }

const HOST_START = { ...COMMAND_START, executor: 'host' }

/** The column of the model in a station row. */
const MODEL_COLUMN = 5

/** The end of a run the runner made, its token counts exact; with the model that answered when given. */
function endOf(params: { model?: string }): Record<string, unknown> {
	return {
		tokens: PARTS,
		...(params.model !== undefined && { model: params.model }),
		runner: {
			session: 'session-r-1',
			agent: 'agent-a',
			processStarted: 'started',
			tokenExactness: 'exact',
		},
	}
}

/** A run of the implementer from 10:00 to 10:06: by default a command run served as asked. */
function runEvents(params: {
	run: string
	startFields?: Record<string, unknown>
	endFields?: Record<string, unknown>
}): LotEvent[] {
	return stationRun({
		run: params.run,
		station: 'implementer',
		start: '10:00',
		end: '10:06',
		startFields: params.startFields ?? COMMAND_START,
		endFields: params.endFields ?? endOf({ model: SERVED_NAME }),
	})
}

/** The text of the report of a working lot holding the events given. */
function linesOf(params: { events: LotEvent[] }): string[] {
	const report = buildLotReport({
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
	return renderLotReport({ report: { ...report, next: null } })
}

/** The model cell of the first station row (cells are two spaces apart or more). */
function modelCellOf(params: { events: LotEvent[] }): string | undefined {
	const row = linesOf(params).find((line) => line.startsWith('implementer '))
	return row?.split(/\s{2,}/)[MODEL_COLUMN]
}

type CellRow = { name: string; events: LotEvent[]; expected: string }

const CELL_ROWS: CellRow[] = [
	{
		name: 'served as asked -> the served name alone',
		events: runEvents({ run: 'a' }),
		expected: SERVED_NAME,
	},
	{
		name: 'served by another model -> the served name, the asked one behind it',
		events: runEvents({ run: 'a', endFields: endOf({ model: OTHER_NAME }) }),
		expected: `${OTHER_NAME} (asked alpha)`,
	},
	{
		name: 'served by the asked model and another -> both served names, the asked one behind them',
		events: runEvents({ run: 'a', endFields: endOf({ model: `${SERVED_NAME}+${OTHER_NAME}` }) }),
		expected: `${SERVED_NAME}+${OTHER_NAME} (asked alpha)`,
	},
	{
		name: 'a command run started without a model -> the served name, nothing asked behind it',
		events: runEvents({ run: 'a', startFields: { executor: 'command', tier: 'standard' } }),
		expected: SERVED_NAME,
	},
	{
		name: 'a command run whose end names no model -> the asked name',
		events: runEvents({ run: 'a', endFields: endOf({}) }),
		expected: 'alpha',
	},
	{
		name: 'a host run whose end names another model -> the asked name, as before',
		events: runEvents({
			run: 'a',
			startFields: HOST_START,
			endFields: endOf({ model: OTHER_NAME }),
		}),
		expected: 'alpha',
	},
	{
		name: 'a served name holding an escape character -> printed escaped',
		events: runEvents({ run: 'a', endFields: endOf({ model: 'maker\u001Bgamma' }) }),
		expected: 'maker\\u{1b}gamma (asked alpha)',
	},
]

describe('renderLotReport: the model cell', () => {
	for (const row of CELL_ROWS)
		it(row.name, () => {
			expect(modelCellOf({ events: row.events })).toBe(row.expected)
		})
})

type AgentsRow = { name: string; events: LotEvent[]; expected: string }

const AGENTS_ROWS: AgentsRow[] = [
	{
		name: 'two runs with an index -> their sum after the tokens',
		events: [...runEvents({ run: 'a' }), ...runEvents({ run: 'b' })],
		expected:
			'agents   2 runs · 0 agents · 6.7M tokens · index 2.8M · in 200k · out 40k · cache read 6M · cache write 460k · money unknown',
	},
	{
		name: 'a run with an index and a host run -> a lower bound, 1 of 2 not exact',
		events: [...runEvents({ run: 'a' }), ...runEvents({ run: 'b', startFields: HOST_START })],
		expected:
			'agents   2 runs · 0 agents · 6.7M tokens · index ≥ 1.4M (1 of 2 not exact) · in 200k · out 40k · cache read 6M · cache write 460k · money unknown',
	},
	{
		name: 'no run with an index -> the line holds none',
		events: runEvents({ run: 'a', startFields: HOST_START }),
		expected:
			'agents   1 run · 0 agents · 3.4M tokens · in 100k · out 20k · cache read 3M · cache write 230k · money unknown',
	},
]

describe('renderLotReport: the cost index on the agents line', () => {
	for (const row of AGENTS_ROWS)
		it(row.name, () => {
			expect(linesOf({ events: row.events }).find((line) => line.startsWith('agents '))).toBe(
				row.expected,
			)
		})
})
