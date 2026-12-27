/**
 * What `readStationRecords` hands to a session read (CB1 sections 3.1, 4.3): `runPositionOf`, the time the timeline's
 * station ends and checks carry, and the events a caller may give instead of the file's. Whole files on disk, pinned
 * seconds of one day; the walk's own rows are in `station-records.test.ts`.
 */
import { realpathSync as realPathOf } from 'node:fs'

import { appendLotEvents } from '../../../test/lot-report-workspace.ts'
import { stationEnd, stationStart } from '../../../test/lot-session-events.ts'
import { createStationLot } from '../../../test/lot-station-workspace.ts'
import {
	checkMove,
	stationMove,
	timeAtSecond,
	writeGateRecord,
} from '../../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readStoreEntries } from '../handover/handover-store-read.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { readStationRecords, runPositionOf } from './station-records.ts'

import { describe, expect, it } from 'vitest'

import type { StationLot } from '../../../test/lot-station-workspace.types.ts'
import type { LotEvent } from '../events/event.types.ts'
import type { TimelineEntry } from './next-station.types.ts'
import type { RunPosition } from './station-records.types.ts'

/** The input of `lotState` for the lot, read the way `lot status` reads it. */
function inputOf(lot: StationLot) {
	const lotFolder = realPathOf(lot.lotFolder)
	const registry = registryOfLotFolder(lotFolder)
	const input = readLotStateInput({ lotFolder, registry, entries: readStoreEntries(registry) })
	if (input === undefined) throw new Error('the lot of the case does not read')
	return { lotFolder, input }
}

type PositionRow = {
	name: string
	event: LotEvent
	starts: LotEvent[]
	expected: RunPosition
}

const POSITION_ROWS: PositionRow[] = [
	{
		name: 'an end with its own step: its own position, whatever its start says',
		event: stationEnd({ second: 2, run: 'r1', station: 'implementer', step: 1 }),
		starts: [stationStart({ second: 1, run: 'r1', station: 'implementer', step: 2 })],
		expected: { step: 1 },
	},
	{
		name: 'an end with its own round: its own position',
		event: stationEnd({ second: 2, run: 'r1', station: 'reviewer', round: 3 }),
		starts: [stationStart({ second: 1, run: 'r1', station: 'reviewer', round: 1 })],
		expected: { round: 3 },
	},
	{
		name: 'an end with no position: the position of its start',
		event: stationEnd({ second: 2, run: 'r1', station: 'implementer' }),
		starts: [stationStart({ second: 1, run: 'r1', station: 'implementer', step: 2 })],
		expected: { step: 2 },
	},
	{
		name: 'an end with no position and no start: no position',
		event: stationEnd({ second: 2, run: 'r1', station: 'implementer' }),
		starts: [],
		expected: {},
	},
]

type Case = {
	title: string
	build: (lot: StationLot) => void
	expected: TimelineEntry[]
}

const START_OF_TEST_WRITER: TimelineEntry = {
	kind: 'station.start',
	run: 'run-test-writer-1',
	station: 'test-writer',
	step: 1,
	at: timeAtSecond(1),
}

const TIME_CASES: Case[] = [
	{
		title: 'a station end and an event check carry their event at',
		build: (lot) => {
			appendLotEvents({
				lot,
				events: [
					...stationMove({ lot, station: 'test-writer', step: 1, start: 1, end: 2 }),
					...checkMove({ lot, check: 'tdd-red', start: 3, end: 4 }),
				],
			})
		},
		expected: [
			START_OF_TEST_WRITER,
			{
				kind: 'station.end',
				run: 'run-test-writer-1',
				station: 'test-writer',
				step: 1,
				at: timeAtSecond(2),
			},
			{ kind: 'check', check: 'tdd-red', passed: true, throwaway: false, at: timeAtSecond(4) },
		],
	},
	{
		title: 'a records-mode check carries its gate record result at',
		build: (lot) => {
			appendLotEvents({
				lot,
				events: stationMove({
					lot,
					station: 'test-writer',
					step: 1,
					start: 1,
					end: 2,
					noStepEvents: true,
				}),
			})
			writeGateRecord({ lot, mode: 'fast', second: 3 })
		},
		expected: [
			START_OF_TEST_WRITER,
			{
				kind: 'station.end',
				run: 'run-test-writer-1',
				station: 'test-writer',
				step: 1,
				at: timeAtSecond(2),
			},
			{ kind: 'check', check: 'gate-fast', passed: true, throwaway: false, at: timeAtSecond(3) },
		],
	},
	{
		title: 'a red carries its tests fingerprint, a station end its change and tests',
		build: (lot) => {
			appendLotEvents({
				lot,
				events: [
					...stationMove({ lot, station: 'test-writer', step: 1, start: 1, end: 2 }),
					...withFields(checkMove({ lot, check: 'tdd-red', start: 3, end: 4 }), 'step.end', {
						tests: 'tests-of-the-red',
					}),
					...withFields(
						stationMove({ lot, station: 'test-reviewer', step: 1, start: 5, end: 6 }),
						'station.end',
						{ change: 'change-read', tests: 'tests-read' },
					),
				],
			})
		},
		expected: [
			START_OF_TEST_WRITER,
			{
				kind: 'station.end',
				run: 'run-test-writer-1',
				station: 'test-writer',
				step: 1,
				at: timeAtSecond(2),
			},
			{
				kind: 'check',
				check: 'tdd-red',
				passed: true,
				throwaway: false,
				tests: 'tests-of-the-red',
				at: timeAtSecond(4),
			},
			{
				kind: 'station.start',
				run: 'run-test-reviewer-5',
				station: 'test-reviewer',
				step: 1,
				at: timeAtSecond(5),
			},
			{
				kind: 'station.end',
				run: 'run-test-reviewer-5',
				station: 'test-reviewer',
				step: 1,
				change: 'change-read',
				tests: 'tests-read',
				at: timeAtSecond(6),
			},
		],
	},
]

/** The events with `fields` added to each one of `kind`. */
function withFields(events: LotEvent[], kind: string, fields: Record<string, string>): LotEvent[] {
	return events.map((event) => (event.kind === kind ? { ...event, ...fields } : event))
}

describe('runPositionOf', () => {
	for (const row of POSITION_ROWS)
		it(row.name, () => {
			const starts = new Map(row.starts.map((start) => [String(start.run), start]))

			expect(runPositionOf({ event: row.event, starts })).toEqual(row.expected)
		})
})

describe('the time the timeline carries', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of TIME_CASES)
		it(row.title, () => {
			const lot = createStationLot()
			row.build(lot)
			const { lotFolder, input } = inputOf(lot)

			expect(readStationRecords({ lotFolder, input }).timeline).toEqual(row.expected)
		})
})

describe('readStationRecords, the events a caller holds', { timeout: STORE_CASE_TIMEOUT }, () => {
	const GIVEN: TimelineEntry[] = [
		{
			kind: 'station.start',
			run: 'run-implementer-5',
			station: 'implementer',
			step: 2,
			at: timeAtSecond(5),
		},
		{
			kind: 'station.end',
			run: 'run-implementer-5',
			station: 'implementer',
			step: 2,
			at: timeAtSecond(6),
		},
	]

	function lotWithFileEvents(): StationLot {
		const lot = createStationLot()
		appendLotEvents({
			lot,
			events: stationMove({ lot, station: 'test-writer', step: 1, start: 1, end: 2 }),
		})
		return lot
	}

	it('events given that differ from the file: the records answer from the events given', () => {
		const lot = lotWithFileEvents()
		const { lotFolder, input } = inputOf(lot)
		const events = stationMove({ lot, station: 'implementer', step: 2, start: 5, end: 6 })

		expect(readStationRecords({ lotFolder, input, events }).timeline).toEqual(GIVEN)
	})

	it('no events given: the records answer from the file', () => {
		const lot = lotWithFileEvents()
		const { lotFolder, input } = inputOf(lot)

		expect(readStationRecords({ lotFolder, input }).timeline).toEqual([
			START_OF_TEST_WRITER,
			{
				kind: 'station.end',
				run: 'run-test-writer-1',
				station: 'test-writer',
				step: 1,
				at: timeAtSecond(2),
			},
		])
	})
})
