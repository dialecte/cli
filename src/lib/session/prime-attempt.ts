import { pairRuns } from '../events/pair-runs.ts'
import { runPositionOf } from '../store/station-records.ts'
import { ATTEMPT_STATIONS } from './prime.constants.ts'

import type { PrimeAttemptParams } from './prime.types.ts'

/**
 * The attempt the next run of the walk's station is (CB1 section 5.3.1): the running start's own recorded attempt, else
 * 1 plus the ended runs of the same station at the same position, the independent fixer counted only after the last
 * independent review's end; null for every answer that is neither a station to start nor one running.
 */
export function attemptOf(params: PrimeAttemptParams): number | null {
	const { station, running } = params
	if (station === null || station.station === null) return null
	if (station.kind !== 'station' && station.kind !== 'running') return null
	const { events } = pairRuns({ events: [...params.events] })
	const recorded =
		running === null || station.kind !== 'running'
			? undefined
			: events.find((event) => event.kind === 'station.start' && event.run === running.run)?.attempt
	if (typeof recorded === 'number') return recorded
	const starts = new Map(
		events.flatMap((event) =>
			event.kind === 'station.start' && typeof event.run === 'string'
				? [[event.run, event] as const]
				: [],
		),
	)
	const ends = events.filter((event) => event.kind === 'station.end')
	const lastReview = ends
		.map((end) => end.station)
		.lastIndexOf(ATTEMPT_STATIONS.independentReviewer)
	const independentFixer =
		station.station === ATTEMPT_STATIONS.fixer && station.step === null && station.round === null
	const counted = ends.filter(function sameAttemptOf(end, index) {
		if (end.station !== station.station) return false
		const position = runPositionOf({ event: end, starts })
		if ((position.step ?? null) !== station.step || (position.round ?? null) !== station.round)
			return false
		return !independentFixer || index > lastReview
	})
	return counted.length + 1
}
