/**
 * `lot station <lot> skip <station> --step|--round <n> --by <who> --reason <why>` (NXT-1 D2, D3): a person, from the
 * main checkout, signs the skip of the walk's next test-reviewer or reviewer; one line lands in the lot's
 * `station-skips.jsonl`, no station event is written, and the walk reads it as that station's approving end: its next
 * moves on, a start of the station after it is accepted, and the skip counts in neither `unplaced` nor `noEnd`.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	station,
} from '../../test/lot-station-workspace.ts'
import { setIdentityEffort } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLotStateInput, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { readStationNext } from '../lib/store/station-records.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SKIP_NOW = new Date('2026-11-09T10:00:00.000Z')
const REASON = 'reviewed by hand with the lead'

/** The skips the row signs: the station, its place and the walk it is the next of. */
type Row = {
	name: string
	walkTo: { station: string; step?: number; round?: number }
	place: string[]
	line: Record<string, unknown>
	next: Record<string, unknown>
}

/** A working lot of effort medium, its walk recorded up to the station asked. */
function lotAt(walkTo: Row['walkTo']): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'medium' })
	recordWalkUpTo({ lot, ...walkTo })
	return lot
}

/** `lot station <lot> skip <station> <place> --by person-a --reason <REASON>` from the main checkout. */
function skip(params: { lot: StationLot; station: string; place: string[] }) {
	return runLot({
		cwd: params.lot.cwd,
		argv: [
			'station',
			params.lot.name,
			'skip',
			params.station,
			...params.place,
			'--by',
			'person-a',
			'--reason',
			REASON,
		],
		now: SKIP_NOW,
	})
}

/** The lines of the lot's `station-skips.jsonl`, read as JSON; none when the file does not exist. */
function skipLinesOf(lot: StationLot): unknown[] {
	const file = join(lot.lotFolder, 'station-skips.jsonl')
	if (!existsSync(file)) return []
	return readFileSync(file, 'utf8')
		.split('\n')
		.filter((line) => line !== '')
		.map((line) => JSON.parse(line) as unknown)
}

/** The walk's next of the lot: kind, station, check, step, round, why and its unplaced and no-end counts. */
function walkNextOf(lot: StationLot): unknown {
	const { lotFolder } = lot
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) throw new Error(`no lot at ${lotFolder}`)
	return readStationNext({ lotFolder, input })?.next
}

const ROWS: Row[] = [
	{
		name: 'a test-reviewer step 1 skip',
		walkTo: { station: 'test-reviewer', step: 1 },
		place: ['--step', '1'],
		line: {
			schema: 1,
			at: SKIP_NOW.toISOString(),
			station: 'test-reviewer',
			step: 1,
			by: 'person-a',
			reason: REASON,
		},
		next: {
			kind: 'station',
			station: 'implementer',
			check: null,
			step: 1,
			round: null,
			why: 'step 1: tests approved, not implemented',
			unplaced: 0,
			noEnd: [],
		},
	},
	{
		name: 'a reviewer round 1 skip',
		walkTo: { station: 'reviewer', round: 1 },
		place: ['--round', '1'],
		line: {
			schema: 1,
			at: SKIP_NOW.toISOString(),
			station: 'reviewer',
			round: 1,
			by: 'person-a',
			reason: REASON,
		},
		next: {
			kind: 'check',
			station: null,
			check: 'gate-full',
			step: null,
			round: null,
			why: 'review approved, no full gate after the last edit',
			unplaced: 0,
			noEnd: [],
		},
	},
]

describe(
	'lot station skip: a person signs the skip of the walk next review (R6)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$name -> exit 0, one skip line, no station event', ({ walkTo, place, line }) => {
			const lot = lotAt(walkTo)
			const events = eventsOf(lot).length

			const result = skip({ lot, station: walkTo.station, place })

			expect({
				exitCode: result.exitCode,
				lines: skipLinesOf(lot),
				written: eventsOf(lot).length - events,
			}).toEqual({
				exitCode: 0,
				lines: [line],
				written: 0,
			})
		})

		it.each(ROWS)(
			"$name -> the walk reads it as the station's approve: its next moves on",
			({ walkTo, place, next }) => {
				const lot = lotAt(walkTo)
				skip({ lot, station: walkTo.station, place })

				expect(walkNextOf(lot)).toEqual(next)
			},
		)

		it("a skip of the first step's test review -> the implementer of that step starts after it", () => {
			const lot = lotAt({ station: 'test-reviewer', step: 1 })
			skip({ lot, station: 'test-reviewer', place: ['--step', '1'] })

			expect(station(lot, ['start', 'implementer', '--step', '1']).exitCode).toBe(0)
		})

		it("a skip of the first step's test review, then an end naming its skip run -> exit 2, a skip is no run, nothing written", () => {
			const lot = lotAt({ station: 'test-reviewer', step: 1 })
			skip({ lot, station: 'test-reviewer', place: ['--step', '1'] })
			const events = eventsOf(lot).length

			const result = station(lot, [
				'end',
				'test-reviewer',
				'--run',
				'skip-1',
				'--verdict',
				'approve',
			])

			expect({
				exitCode: result.exitCode,
				output: result.output,
				written: eventsOf(lot).length - events,
				skips: skipLinesOf(lot).length,
			}).toEqual({
				exitCode: 2,
				output: `lot station: --run skip-1 names no start of the lot ${lot.name}`,
				written: 0,
				skips: 1,
			})
		})
	},
)
