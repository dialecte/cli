/** What a runner's end record says, as the lot report reads and prints it (A1b O-4 to O-6). */
import { LOT_WORKTREE } from '../../../test/report-events.constants.ts'
import { stationRun, timeOf } from '../../../test/report-events.ts'
import { buildLotReport } from './lot-report.ts'
import { renderLotReport } from './render-report.ts'

import { describe, expect, it } from 'vitest'

import type { LotEvent } from './event.types.ts'
import type { LotReport } from './lot-report.types.ts'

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

/** A test-writer step 1 run ended with the fields given, its start holding the extra fields given. */
function endedRun(params: {
	startFields?: Record<string, unknown>
	endFields: Record<string, unknown>
}): LotEvent[] {
	return stationRun({
		run: 'tw',
		station: 'test-writer',
		start: '10:00',
		end: '10:06',
		startFields: { step: 1, ...params.startFields },
		endFields: params.endFields,
	})
}

/** The `runner` record of an end, with the fields given. */
function runnerOf(fields: Record<string, unknown>): Record<string, unknown> {
	return { session: 'session-r-1', agent: 'agent-a', processStarted: 'started', ...fields }
}

const PARTS = { input: 100, output: 20, cacheRead: 3000, cacheWrite: 400 }

type TokenRow = {
	name: string
	startFields?: Record<string, unknown>
	endFields: Record<string, unknown>
	value: number
	exactness: 'exact' | 'atLeast'
	exact: boolean
	notExact: number
}

const TOKEN_ROWS: TokenRow[] = [
	{
		name: 'O-4: four parts, tokenExactness atLeast -> the run and the lot total are a lower bound',
		endFields: { tokens: PARTS, runner: runnerOf({ tokenExactness: 'atLeast' }) },
		value: 3520,
		exactness: 'atLeast',
		exact: false,
		notExact: 1,
	},
	{
		name: 'O-4: four parts, tokenExactness exact -> the run and the lot total are exact',
		endFields: { tokens: PARTS, runner: runnerOf({ tokenExactness: 'exact' }) },
		value: 3520,
		exactness: 'exact',
		exact: true,
		notExact: 0,
	},
	{
		name: 'O-4: four parts, no runner -> the run and the lot total are exact',
		endFields: { tokens: PARTS },
		value: 3520,
		exactness: 'exact',
		exact: true,
		notExact: 0,
	},
	{
		name: 'O-4: a reported total, tokenExactness atLeast -> the run and the lot total are a lower bound',
		endFields: { tokens: { total: 500 }, runner: runnerOf({ tokenExactness: 'atLeast' }) },
		value: 500,
		exactness: 'atLeast',
		exact: false,
		notExact: 1,
	},
	{
		name: 'F-9c: executor command and a runner saying exact -> an agent run stays exact',
		startFields: { executor: 'command' },
		endFields: { tokens: PARTS, runner: runnerOf({ tokenExactness: 'exact' }) },
		value: 3520,
		exactness: 'exact',
		exact: true,
		notExact: 0,
	},
	{
		name: 'F-9a: four parts, executor command, no runner -> the run and the lot total are a lower bound',
		startFields: { executor: 'command' },
		endFields: { tokens: PARTS },
		value: 3520,
		exactness: 'atLeast',
		exact: false,
		notExact: 1,
	},
	{
		name: 'F-9b: four parts, executor host, no runner -> the run and the lot total are exact',
		startFields: { executor: 'host' },
		endFields: { tokens: PARTS },
		value: 3520,
		exactness: 'exact',
		exact: true,
		notExact: 0,
	},
]

describe('buildLotReport: the tokens of a run the runner made', () => {
	for (const row of TOKEN_ROWS)
		it(row.name, () => {
			const events = endedRun({ startFields: row.startFields, endFields: row.endFields })

			const report = reportOf({ events })

			expect({ run: report.runs[0]?.tokens, total: report.totals.tokens.total }).toEqual({
				run: { value: row.value, exactness: row.exactness },
				total: { value: row.value, exact: row.exact, notExact: row.notExact, stations: 1 },
			})
		})
})

type OutsideRow = {
	name: string
	events: LotEvent[]
	outside: { prompts: number; answers: number; cancels: number } | null
}

const OUTSIDE_ROWS: OutsideRow[] = [
	{
		name: 'O-5: an end with runner.outside -> the counts',
		events: endedRun({
			endFields: { runner: runnerOf({ outside: { prompts: 1, answers: 2, cancels: 0 } }) },
		}),
		outside: { prompts: 1, answers: 2, cancels: 0 },
	},
	{
		name: 'O-5: an end with no runner -> null',
		events: endedRun({ endFields: {} }),
		outside: null,
	},
	{
		name: 'O-5: an open run -> null',
		events: stationRun({ run: 'tw', station: 'test-writer', start: '10:00', end: null }),
		outside: null,
	},
	{
		name: 'O-5: a stored outside that is not the three counts -> null',
		events: endedRun({ endFields: { runner: runnerOf({ outside: { prompts: 1 } }) } }),
		outside: null,
	},
	{
		name: 'O-5: a stored outside with a count below 0 -> null',
		events: endedRun({
			endFields: { runner: runnerOf({ outside: { prompts: -1, answers: 0, cancels: 0 } }) },
		}),
		outside: null,
	},
	{
		name: 'O-5: an older runner record without outside -> null',
		events: endedRun({ endFields: { runner: runnerOf({}) } }),
		outside: null,
	},
]

describe('buildLotReport: what readers of the relay did', () => {
	for (const row of OUTSIDE_ROWS)
		it(row.name, () => {
			const report = reportOf({ events: row.events })

			expect(report.runs[0]?.outside).toStrictEqual(row.outside)
		})
})

type RelayRow = {
	name: string
	writer: { prompts: number; answers: number; cancels: number }
	reviewer: { prompts: number; answers: number; cancels: number }
	lines: string[]
}

const NOBODY = { prompts: 0, answers: 0, cancels: 0 }

const RELAY_ROWS: RelayRow[] = [
	{
		name: 'O-6: two runs readers acted on -> one relay line naming both',
		writer: { prompts: 1, answers: 2, cancels: 0 },
		reviewer: { prompts: 0, answers: 0, cancels: 1 },
		lines: [
			'relay    test-writer step 1: 1 prompt, 2 answers, 0 cancels · reviewer round 1: 0 prompts, 0 answers, 1 cancel',
		],
	},
	{
		name: 'O-6: two runs with only zeros -> no relay line',
		writer: NOBODY,
		reviewer: NOBODY,
		lines: [],
	},
	{
		name: 'O-6: one run a reader acted on beside one nobody did -> the line names it alone',
		writer: { prompts: 1, answers: 2, cancels: 0 },
		reviewer: NOBODY,
		lines: ['relay    test-writer step 1: 1 prompt, 2 answers, 0 cancels'],
	},
]

describe('renderLotReport: the relay line', () => {
	for (const row of RELAY_ROWS)
		it(row.name, () => {
			const events = [
				...endedRun({ endFields: { runner: runnerOf({ outside: row.writer }) } }),
				...stationRun({
					run: 'rv',
					station: 'reviewer',
					start: '10:10',
					end: '10:16',
					startFields: { round: 1 },
					endFields: { runner: runnerOf({ outside: row.reviewer }) },
				}),
			]

			const lines = renderLotReport({ report: { ...reportOf({ events }), next: null } })

			const agentsAt = lines.findIndex((line) => line.startsWith('agents'))
			const afterAgents = lines.slice(agentsAt + 1, agentsAt + 1 + row.lines.length)
			expect({
				relay: lines.filter((line) => line.startsWith('relay')),
				afterAgents,
			}).toEqual({ relay: row.lines, afterAgents: row.lines })
		})
})
