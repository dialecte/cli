/**
 * The family pin of RND-1F (rows F1-F5): every reader that needs the start of a run reads the first start `pairRuns`
 * pairs to it. Each row's log holds start A of run R (step 1, round 1, attempt 1), a later second start of R (step 2,
 * round 2, attempt 3) and an end of R that names nothing, so the answer tells A from the second start.
 */
import { realpathSync as realPathOf } from 'node:fs'

import { LOT_NAME } from '../../../test/lot-describe.constants.ts'
import { appendLotEvents } from '../../../test/lot-report-workspace.ts'
import { sessionEvent, sessionTimeOf, stationEnd } from '../../../test/lot-session-events.ts'
import { createStationLot } from '../../../test/lot-station-workspace.ts'
import { nextStationOf } from '../../../test/prime-fixtures.ts'
import { writeRound } from '../../../test/reopen-lot-rounds.ts'
import { reopenableLot, writeReadyMark, writeReopen } from '../../../test/reopen-lot.ts'
import { eventOf } from '../../../test/report-events.ts'
import {
	AFTER_REOPEN_END,
	AFTER_REOPEN_START,
	KEYED_RUN,
	LATER_END,
} from '../../../test/station-end-key.constants.ts'
import { appendEvents, keyedRun } from '../../../test/station-end-key.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readStoreEntries } from '../handover/handover-store-read.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readLotStateInput, registryOfLotFolder } from '../store/lot-records.ts'
import { REOPEN_APPROVE_LINES } from '../store/reopen-lot.constants.ts'
import { reopenReviewReasonOf } from '../store/reopen-lot.ts'
import { readStationRecords } from '../store/station-records.ts'
import { lotSessionOf } from './lot-session.ts'
import { attemptOf } from './prime-attempt.ts'
import { previousOf } from './prime-previous.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotEvent } from '../events/event.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const RUN = 'run-r'

type Position = { step: number; round: number; attempt: number }

const FIRST_POSITION: Position = { step: 1, round: 1, attempt: 1 }
const SECOND_POSITION: Position = { step: 2, round: 2, attempt: 3 }

/** A start of `run` in memory at `second`, at `position`. */
function startAt(params: {
	second: number
	run: string
	station: string
	position: Partial<Position>
}): LotEvent {
	const { second, run, station, position } = params
	return sessionEvent({ second, kind: 'station.start', run, station, ...position })
}

/** The log of the family: A, the second start, an end of R naming nothing (exit 0, or the verdict). */
function familyLog(params: { station: string; verdict?: string }): LotEvent[] {
	const { station, verdict } = params
	return [
		startAt({ second: 1, run: RUN, station, position: FIRST_POSITION }),
		startAt({ second: 2, run: RUN, station, position: SECOND_POSITION }),
		stationEnd({ second: 3, run: RUN, station, exit: 0, ...(verdict && { verdict }) }),
	]
}

/** A disk lot holding `events` (the lot name set on them). */
function timelineOf(params: { events: LotEvent[] }): ReturnType<typeof readStationRecords> {
	const lot = createStationLot()
	appendLotEvents({ lot, events: params.events })
	const lotFolder = realPathOf(lot.lotFolder)
	const registry = registryOfLotFolder(lotFolder)
	const input = readLotStateInput({ lotFolder, registry, entries: readStoreEntries(registry) })
	if (input === undefined) throw new Error('the lot of the case does not read')
	return readStationRecords({ lotFolder, input })
}

type Row = { name: string; run: () => unknown; expected: () => unknown }

const ROWS: Row[] = [
	{
		name: 'F1: lotSessionOf, a second ended run at step 2 -> 2 steps (R counts at step 1, not at the second start)',
		run: function sessionStepCount() {
			const events = [
				...familyLog({ station: 'implementer' }),
				startAt({ second: 4, run: 'run-q', station: 'implementer', position: { step: 2 } }),
				stationEnd({ second: 5, run: 'run-q', station: 'implementer', exit: 0 }),
			]

			return lotSessionOf({ events, timeline: [] }).steps
		},
		expected: () => 2,
	},
	{
		name: 'F2: previousOf, the end of R -> printed at step 1 round 1 (A)',
		run: function previousEntries() {
			const events = familyLog({ station: 'reviewer' })

			return previousOf({ records: { events, answers: [], transitions: [] } }).entries
		},
		expected: () => [{ at: sessionTimeOf({ second: 3 }), text: 'reviewer step 1 exit 0' }],
	},
	{
		name: 'F3a: attemptOf, R running with no end -> the attempt of A (2), not of the second start (3)',
		run: function recordedAttempt() {
			const events = [
				startAt({ second: 1, run: RUN, station: 'reviewer', position: { round: 1, attempt: 2 } }),
				startAt({ second: 2, run: RUN, station: 'reviewer', position: { round: 2, attempt: 3 } }),
			]
			const running = { run: RUN, station: 'reviewer', at: sessionTimeOf({ second: 1 }) }

			return attemptOf({
				station: nextStationOf({ kind: 'running', station: 'reviewer', round: 1 }),
				running,
				events,
			})
		},
		expected: () => 2,
	},
	{
		name: 'F3b: attemptOf, a second end of a run and an end repeating a hostEvent -> each run counted once (3)',
		run: function countedEnds() {
			function at(params: { run: string; second: number }): LotEvent {
				return startAt({ ...params, station: 'implementer', position: { step: 1 } })
			}
			const events = [
				at({ run: 'run-1', second: 1 }),
				stationEnd({ second: 2, run: 'run-1', station: 'implementer' }),
				stationEnd({ second: 3, run: 'run-1', station: 'implementer' }),
				at({ run: 'run-2', second: 4 }),
				stationEnd({ second: 5, run: 'run-2', station: 'implementer', hostEvent: 'h-1' }),
				at({ run: 'run-3', second: 6 }),
				stationEnd({ second: 7, run: 'run-3', station: 'implementer', hostEvent: 'h-1' }),
			]

			return attemptOf({
				station: nextStationOf({ station: 'implementer', step: 1 }),
				running: null,
				events,
			})
		},
		expected: () => 3,
	},
	{
		name: 'F4: the timeline entry of the end of R (disk lot) -> the position of A',
		run: function timelinePosition() {
			const events = familyLog({ station: 'reviewer' })

			const entry = timelineOf({ events }).timeline.find((each) => each.kind === 'station.end')

			return { step: entry?.step, round: entry?.round }
		},
		expected: () => ({ step: 1, round: 1 }),
	},
	{
		name: 'F5: reopenReviewReasonOf, reopened at round 2, an approving reviewer end of R, A at round 1 -> noReview',
		run: function reopenReason() {
			const lot = reopenableLot()
			writeReopen({ lot, round: 2 })
			writeRound({ lot, round: 2 })
			writeReadyMark({ lot })
			const [start, end] = keyedRun({
				run: KEYED_RUN,
				station: 'reviewer',
				start: { round: 1 },
				end: { verdict: 'approve' },
				startAt: AFTER_REOPEN_START,
				endAt: AFTER_REOPEN_END,
			})
			const later = eventOf({
				id: 'ev-second-start',
				at: LATER_END,
				kind: 'station.start',
				lot: LOT_NAME,
				run: KEYED_RUN,
				station: 'reviewer',
				round: 2,
			})
			appendEvents({ lotFolder: lot.lotFolder, events: [start, end, later] })

			return reopenReviewReasonOf({ lotFolder: lot.lotFolder, worktree: lot.worktree })
		},
		expected: () =>
			fillMessage({
				template: REOPEN_APPROVE_LINES.noReview,
				values: { lot: LOT_NAME, round: '2' },
			}),
	},
]

describe('every reader takes the first start of a run', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ run, expected }) => {
		expect(run()).toEqual(expected())
	})
})
