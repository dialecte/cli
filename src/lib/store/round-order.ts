/**
 * The one current round (WRD-1 design D1): the highest round a completed reviewer end reviewed, and the two tests the
 * walk and the start check read from it. Pure, with no value imports, so `next-station.ts` and `round-cap.ts` both
 * import it.
 */
import type { RoundOrderEnd } from './round-order.types.ts'

/** The highest round a completed reviewer end reviewed; 0 for none. */
export function highestReviewedRound(params: { ends: readonly RoundOrderEnd[] }): number {
	const { ends } = params
	const rounds = ends.flatMap((end) =>
		end.station === 'reviewer' && end.round !== undefined && end.completed ? [end.round] : [],
	)
	return Math.max(0, ...rounds)
}

/** Whether `round` is below the highest reviewed round: a later review superseded it (the fixer, adjudicator and fast-gate rows). */
export function isSupersededRound(params: { round: number; highest: number }): boolean {
	const { round, highest } = params
	return round < highest
}

/** Whether `round` is below the highest snapshot round: a later snapshot took the tree, so no reviewer may take it (the reviewer row). */
export function isStaleSnapshotRound(params: { round: number; highestSnapshot: number }): boolean {
	const { round, highestSnapshot } = params
	return round < highestSnapshot
}
