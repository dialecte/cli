/** A hand-over lot whose events file holds judging and edit station runs, for the card's `reviews` row. */
import { appendFileSync } from 'node:fs'

import { AGAIN_VERDICTS } from '../src/lib/store/next-station.constants.ts'
import {
	REVIEWS_AGENT,
	REVIEWS_PROCESS_STARTED,
	REVIEWS_SESSION,
} from './handover-reviews.constants.ts'
import { stationRun } from './report-events.ts'
import { createHandoverLot } from './step-events-handover.ts'

// type only: the base holds no runner module, a runtime import would stop the card cases there
import type { RunnerRecord } from '../src/lib/events/runner-attestation.types.ts'
import type { RecordedRun } from './handover-reviews.types.ts'
import type { HandoverLot } from './step-events-handover.types.ts'

/** The `runner` the cli writes on the start of a runner run, and on its end: `verdictFrom` on an own-word end only. */
function runnerOf(params: { verdict?: string }): RunnerRecord {
	const ownWord =
		params.verdict !== undefined && !(AGAIN_VERDICTS as readonly string[]).includes(params.verdict)
	return {
		session: REVIEWS_SESSION,
		agent: REVIEWS_AGENT,
		processStarted: REVIEWS_PROCESS_STARTED,
		...(ownWord && { verdictFrom: 'station' as const }),
	}
}

/** A hand-over lot whose events file holds the runs, one start and one end each, in the order given. */
export function lotWithRuns(params: { runs: RecordedRun[] }): HandoverLot {
	const lot = createHandoverLot()
	params.runs.forEach((run, index) => {
		const minute = 10 + index
		for (const event of stationRun({
			run: `run-reviews-${index}`,
			station: run.station,
			start: `10:${minute}:00`,
			end: `10:${minute}:30`,
			startFields: {
				step: run.step ?? 1,
				agent: REVIEWS_AGENT,
				tier: 'strong',
				...(run.byRunner && { runner: runnerOf({}) }),
			},
			endFields: {
				step: run.step ?? 1,
				...(run.verdict !== undefined && { verdict: run.verdict }),
				...(run.exit !== undefined && { exit: run.exit }),
				...(run.byRunner && { runner: runnerOf({ verdict: run.verdict }) }),
			},
		}))
			appendFileSync(lot.eventsFile, `${JSON.stringify({ ...event, lot: lot.lotName })}\n`)
	})
	return lot
}
