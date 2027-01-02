/**
 * The one read of a lot's station runs (OB3a-1, D6): `events.jsonl` paired and summed. File reads only: no git, no
 * child process in this module or what it imports.
 */
import { join } from 'node:path'

import { STORE_FILES } from '../store/store.constants.ts'
import { STATION_KIND_PREFIX, STEP_KIND_PREFIX } from './events.constants.ts'
import { summarizeStationRuns } from './lot-report.ts'
import { pairRuns, runsOfKind } from './pair-runs.ts'
import { readEvents } from './read-events.ts'

import type { EventRun } from './event.types.ts'
import type { StationRunsSummary } from './lot-report.types.ts'

/**
 * A lot folder's station runs, summed as the report sums them (a run without its end counts as running), its step
 * runs apart, and the count of damaged lines. A folder without events gives none.
 */
export function readStationRuns(params: { lotFolder: string }): {
	stationRuns: EventRun[]
	stepRuns: EventRun[]
	summary: StationRunsSummary
	damaged: number
} {
	const { events, damaged } = readEvents({ file: join(params.lotFolder, STORE_FILES.events) })
	const { runs } = pairRuns({ events })
	const stationRuns = runsOfKind({ runs, prefix: STATION_KIND_PREFIX })
	return {
		stationRuns,
		stepRuns: runsOfKind({ runs, prefix: STEP_KIND_PREFIX }),
		summary: summarizeStationRuns({ stationRuns, terminal: false }),
		damaged,
	}
}
