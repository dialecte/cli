import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'

/**
 * What a station start is judged against (NXT-1 D1): the walk's next (null for a simulated lot), the brief's step count,
 * and the station the start names with its step and round.
 */
export type StationOrderParams = {
	next: LotStatusStation | null
	/** The brief's step count (`readBriefStepCount`): the steps a test-writer may re-enter. */
	steps: number
	/** The station the start names, raw (`implementer-strong` as given). */
	station: string
	step?: number
	round?: number
}

/** A start the walk's order refuses: the walk's next it does not follow (the verb builds its line from it). */
export type StationOrderRefusal = { next: LotStatusStation }
