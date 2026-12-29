import { EDIT_STATIONS } from '../store/next-station.constants.ts'

import type { LotEvent } from '../events/event.types.ts'

/**
 * The end of the lot's last ended implementer or fixer run when no passing whole `tdd green` proved it; `undefined`
 * when one did, or when no such run has ended.
 *
 * @intent tell whether the production a red judges may be unfinished
 * @internal
 */
export function lastEditUnproven(params: {
	/** The lot's events, in the order its events file holds them. */
	events: readonly LotEvent[]
	/** The real path of the lot's worktree: a `tdd green` of another one proves nothing here. */
	worktree: string
}): LotEvent | undefined {
	const { events, worktree } = params
	const at = events.map(isProductionEnd).lastIndexOf(true)
	if (at === -1) return undefined
	const end = events[at]
	const started = events.findIndex(
		(event) => event.kind === 'station.start' && event.run === end.run,
	)
	const next = events.findIndex((event, position) => position > at && isEditStart(event))
	// as a claim is read: the last whole green between the run's start and the next edit station
	const green = events
		.map(
			(event, position) =>
				position > (started === -1 ? at : started) &&
				(next === -1 || position < next) &&
				isWholeGreenOf({ event, worktree }),
		)
		.lastIndexOf(true)
	if (green === -1 || events[green].exit !== 0) return end
	const sameState = end.stateHash !== undefined && events[green].stateHash === end.stateHash
	return green > at || sameState ? undefined : end
}

/** The end of a run that may write production: an implementer's (strong or not) or a fixer's. */
function isProductionEnd(event: LotEvent): boolean {
	const { station } = event
	return (
		event.kind === 'station.end' &&
		(station === 'implementer' || station === 'implementer-strong' || station === 'fixer')
	)
}

function isEditStart(event: LotEvent): boolean {
	const { station } = event
	return (
		event.kind === 'station.start' &&
		(station === 'implementer-strong' || EDIT_STATIONS.some((edit) => edit === station))
	)
}

/** A whole `tdd green` of the worktree itself: none naming a file, none of a review throwaway. */
function isWholeGreenOf(params: { event: LotEvent; worktree: string }): boolean {
	const { event } = params
	return (
		event.kind === 'step.end' &&
		event.step === 'tdd-green' &&
		event.worktree === params.worktree &&
		event.throwaway !== true &&
		event.narrowed !== true
	)
}
