/**
 * The one read of a lot's station runs (OB3a-1, D6): the events paired, the station runs summed as the report sums
 * them, the step runs apart and the damaged lines counted. The hand-over card's usage is read through it.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { appendLotEvents } from '../../../test/lot-report-workspace.ts'
import { createStationLot } from '../../../test/lot-station-workspace.ts'
import { runsOf, stationRun, stepRun } from '../../../test/report-events.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { readHandoverUsage } from './handover-usage.ts'
import { summarizeStationRuns } from './lot-report.ts'
import { readStationRuns } from './read-station-runs.ts'

import { describe, expect, it, onTestFinished } from 'vitest'

import type { LotEvent } from './event.types.ts'

/** A command run of a station, ended with its four token parts and its money. */
const ENDED_RUN: LotEvent[] = stationRun({
	run: 'run-1',
	station: 'implementer',
	start: '10:00',
	end: '10:10',
	startFields: { executor: 'command', model: 'model-a', tier: 'strong', agent: 'agent-a' },
	endFields: {
		model: 'model-a',
		tokens: { input: 100, output: 20, cacheRead: 3000, cacheWrite: 400 },
		money: { amount: 1.5, currency: 'USD' },
	},
})

const OPEN_RUN: LotEvent[] = stationRun({
	run: 'run-2',
	station: 'reviewer',
	start: '10:20',
	end: null,
})

const STEP_RUN: LotEvent[] = stepRun({
	run: 'step-1',
	step: 'gate-fast',
	start: '10:02',
	end: '10:04',
})

/** The tokens of the ended run as the report sums them: a command run no runner vouched for is a lower bound. */
const SUMMED_TOKENS = {
	total: { value: 3520, exact: false, notExact: 1, stations: 1 },
	fields: {
		input: { known: 100, unknownStations: 0 },
		output: { known: 20, unknownStations: 0 },
		cacheRead: { known: 3000, unknownStations: 0 },
		cacheWrite: { known: 400, unknownStations: 0 },
		total: { known: null, unknownStations: 1 },
	},
}

/** A folder holding `events.jsonl` with the events, one line each, and `tail` written after them. */
function eventsFolder(params: { events: LotEvent[]; tail: string }): string {
	const folder = emptyFolder()
	const lines = params.events.map((event) => `${JSON.stringify(event)}\n`).join('')
	writeFileSync(join(folder, STORE_FILES.events), `${lines}${params.tail}`)
	return folder
}

/** A folder removed when the case ends. */
function emptyFolder(): string {
	const folder = mkdtempSync(join(tmpdir(), 'station-runs-'))
	onTestFinished(function removeFolder() {
		rmSync(folder, { recursive: true, force: true })
	})
	return folder
}

/** What the read gives for these events: the runs of each kind, the station runs summed, the damaged lines. */
function readOf(params: { events: LotEvent[]; damaged: number }) {
	const stationRuns = runsOf({ events: params.events, kindPrefix: 'station' })
	return {
		stationRuns,
		stepRuns: runsOf({ events: params.events, kindPrefix: 'step' }),
		summary: summarizeStationRuns({ stationRuns, terminal: false }),
		damaged: params.damaged,
	}
}

type ReadRow = { name: string; events: LotEvent[]; tail: string; damaged: number }

const READ_ROWS: ReadRow[] = [
	{
		name: 'station runs and a step run -> each kind apart, no damaged line',
		events: [...ENDED_RUN, ...STEP_RUN, ...OPEN_RUN],
		tail: '',
		damaged: 0,
	},
	{
		name: 'step runs alone -> no station run, nothing summed',
		events: STEP_RUN,
		tail: '',
		damaged: 0,
	},
	{
		name: 'a line of no JSON -> counted damaged, the runs still read',
		events: ENDED_RUN,
		tail: 'not a record\n',
		damaged: 1,
	},
	{
		name: 'a line of no JSON and a torn last line -> 2 damaged',
		events: ENDED_RUN,
		tail: 'not a record\n{"at":',
		damaged: 2,
	},
]

describe('readStationRuns', () => {
	it.each(READ_ROWS)('$name', ({ events, tail, damaged }) => {
		const lotFolder = eventsFolder({ events, tail })

		expect(readStationRuns({ lotFolder })).toEqual(readOf({ events, damaged }))
	})

	it('a folder with no events file -> no run, no damaged line', () => {
		expect(readStationRuns({ lotFolder: emptyFolder() })).toEqual(
			readOf({ events: [], damaged: 0 }),
		)
	})
})

describe('the usage of a hand-over, over the shared read', { timeout: STORE_CASE_TIMEOUT }, () => {
	it("a lot's card usage holds the tokens the shared read sums, and its figures as before", () => {
		const lot = createStationLot({ state: 'committed' })
		appendLotEvents({ lot, events: ENDED_RUN })

		expect({
			usage: readHandoverUsage({ folder: lot.lotFolder }),
			shared: readStationRuns({ lotFolder: lot.lotFolder }).summary.tokens,
		}).toEqual({
			usage: {
				tokens: SUMMED_TOKENS,
				agents: 1,
				runs: 1,
				agentTime: { known: 600, unknownRuns: 0 },
				money: [{ currency: 'USD', amount: 1.5 }],
			},
			shared: SUMMED_TOKENS,
		})
	})
})
