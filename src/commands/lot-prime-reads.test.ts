/**
 * The two seams `lot prime` reads through (CB1 section 4.3, step 2 rows 5 and 6): `lotStatusOfInput` answers from the
 * `events` it is given, else from the lot's file; `stationNextOf` over records read equals `readStationNext`.
 */
import { playedLot } from '../../test/lot-prime-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readStoreEntries } from '../lib/handover/handover-store-read.ts'
import { readCheckedLotState, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { readStationNext, readStationRecords, stationNextOf } from '../lib/store/station-records.ts'
import { lotStatusOfInput } from './lot-status.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { Move } from '../../test/station-records-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The input and keep of the lot as its one reader reads them, and the registry's entries. */
function readOf(lot: StationLot) {
	const registry = registryOfLotFolder(lot.lotFolder)
	const entries = readStoreEntries(registry)
	const checked = readCheckedLotState({ lotFolder: lot.lotFolder, registry, entries })
	if (checked === undefined || !('input' in checked)) throw new Error('the lot does not read')
	return { input: checked.input, keep: checked.keep, entries }
}

/** The station block of `lotStatusOfInput`, given `events` or not. */
function stationOf(params: {
	lot: StationLot
	events?: Parameters<typeof lotStatusOfInput>[0]['events']
}) {
	const { input, keep, entries } = readOf(params.lot)
	const { station } = lotStatusOfInput({
		input,
		keep,
		lotFolder: params.lot.lotFolder,
		entries,
		events: params.events,
	})
	return station === null
		? null
		: { kind: station.kind, station: station.station, check: station.check }
}

describe('lotStatusOfInput, events?', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('given events that differ from the file -> the station answers from them; without events -> from the file', () => {
		const lot = playedLot({ moves: [{ station: 'test-writer', step: 1, exit: 0 }] })

		function answers() {
			return {
				givenNone: stationOf({ lot, events: [] }),
				fromFile: stationOf({ lot }),
			}
		}

		expect(answers()).toEqual({
			givenNone: { kind: 'station', station: 'test-writer', check: null },
			fromFile: { kind: 'check', station: null, check: 'tdd-red' },
		})
	})
})

const STORIES: Array<{ name: string; moves: Move[]; simulated?: boolean }> = [
	{ name: 'a lot waiting for a station', moves: [] },
	{ name: 'a lot whose test-writer ended', moves: [{ station: 'test-writer', step: 1, exit: 0 }] },
	{ name: 'a lot with an implementer running', moves: [{ open: 'implementer', step: 1 }] },
	{ name: 'a simulated lot', moves: [], simulated: true },
]

describe('stationNextOf', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const story of STORIES)
		it(`${story.name} -> over its records, the answer readStationNext gives`, () => {
			const lot = playedLot(story)
			const { input } = readOf(lot)

			const records = readStationRecords({ lotFolder: lot.lotFolder, input })

			expect(stationNextOf({ input, records })).toEqual(
				readStationNext({ lotFolder: lot.lotFolder, input }),
			)
		})
})
