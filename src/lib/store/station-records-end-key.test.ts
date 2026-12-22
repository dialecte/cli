/**
 * The timeline entry of a station end (RND-1 D3, rows W1, W1b, W2): an end takes each of its step and round it does not
 * name from its paired start, so an end naming only the field its station is not keyed by is placed; the attempt never
 * reaches the timeline.
 */
import { realpathSync as realPathOf } from 'node:fs'

import { appendLotEvents } from '../../../test/lot-report-workspace.ts'
import { createStationLot } from '../../../test/lot-station-workspace.ts'
import { KEYED_RUN } from '../../../test/station-end-key.constants.ts'
import { keyedRun } from '../../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readStoreEntries } from '../handover/handover-store-read.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { readStationRecords } from './station-records.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { KeyedFields } from '../../../test/station-end-key.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	name: string
	station: string
	start: KeyedFields
	end: KeyedFields
	expected: { step?: number; round?: number }
}

const ROWS: Row[] = [
	{
		name: 'W1: a step station’s start at step 2 and round 1, its end naming round 1 only → the end is placed at step 2',
		station: 'test-writer',
		start: { step: 2, round: 1 },
		end: { round: 1 },
		expected: { step: 2, round: 1 },
	},
	{
		name: 'W1b: a reviewer’s start at step 2 and round 1, its end naming step 2 only → the end is placed at round 1',
		station: 'reviewer',
		start: { step: 2, round: 1 },
		end: { step: 2 },
		expected: { step: 2, round: 1 },
	},
	{
		name: 'W2: an end naming nothing, its start holding step, round and attempt → step and round, no attempt',
		station: 'reviewer',
		start: { step: 2, round: 1, attempt: 3 },
		end: {},
		expected: { step: 2, round: 1 },
	},
]

describe('the timeline entry of a station end (RND-1)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ station, start, end, expected }) => {
		const lot = createStationLot()
		appendLotEvents({ lot, events: keyedRun({ run: KEYED_RUN, station, start, end }) })
		const lotFolder = realPathOf(lot.lotFolder)
		const registry = registryOfLotFolder(lotFolder)
		const input = readLotStateInput({ lotFolder, registry, entries: readStoreEntries(registry) })
		if (input === undefined) throw new Error('the lot of the case does not read')

		const { timeline } = readStationRecords({ lotFolder, input })

		expect(timeline.find((entry) => entry.kind === 'station.end')).toStrictEqual({
			kind: 'station.end',
			run: KEYED_RUN,
			station,
			at: expect.any(String),
			...expected,
		})
	})
})
