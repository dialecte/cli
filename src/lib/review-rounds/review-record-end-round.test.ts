/**
 * The verdict rows of the review stations' ends in `review.jsonl` (RND-1 D3, rows V1-V4): an end that names no round
 * is written at its start's round; the start's vendor and model still reach the row.
 */
import { appendLotEvents } from '../../../test/lot-report-workspace.ts'
import { createStationLot } from '../../../test/lot-station-workspace.ts'
import {
	AFTER_REOPEN_END,
	KEYED_RUN,
	START_MODEL,
	START_VENDOR,
} from '../../../test/station-end-key.constants.ts'
import { keyedRun } from '../../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readReviewRecord, writeReviewRecord } from './review-record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { KeyedFields } from '../../../test/station-end-key.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const APPROVE = { verdict: 'approve' }

/** The verdict row of a reviewer end approving at `AFTER_REOPEN_END`, `by` its station and round and `extra` over it. */
function rowOf(params: { round?: number; extra?: Record<string, unknown> }) {
	return {
		schema: 1,
		kind: 'verdict',
		at: AFTER_REOPEN_END,
		by: {
			kind: 'station',
			station: 'reviewer',
			...(params.round === undefined ? {} : { round: params.round }),
		},
		...params.extra,
		verdict: 'approve',
	}
}

type Row = { name: string; start: KeyedFields | null; end: KeyedFields; expected: unknown }

const ROWS: Row[] = [
	{
		name: 'V1: an end with no round, its start at round 2 → the row carries round 2',
		start: { round: 2 },
		end: APPROVE,
		expected: rowOf({ round: 2 }),
	},
	{
		name: 'V2: an end that names round 2 → the row carries round 2',
		start: {},
		end: { ...APPROVE, round: 2 },
		expected: rowOf({ round: 2 }),
	},
	{
		name: 'V3: an end recorded alone with no round → the row carries none',
		start: null,
		end: APPROVE,
		expected: rowOf({}),
	},
	{
		name: 'V4: an end whose start gives a vendor and a model → the row carries them (the starts map is by run)',
		start: { vendor: START_VENDOR, model: START_MODEL },
		end: APPROVE,
		expected: rowOf({ extra: { vendor: START_VENDOR, model: START_MODEL } }),
	},
]

describe('the verdict row of a reviewer end (RND-1)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ start, end, expected }) => {
		const lot = createStationLot()
		appendLotEvents({
			lot,
			events: keyedRun({ run: KEYED_RUN, station: 'reviewer', start, end }),
		})

		writeReviewRecord({ folder: lot.lotFolder })

		expect(readReviewRecord({ folder: lot.lotFolder })?.verdicts).toStrictEqual([expected])
	})
})
