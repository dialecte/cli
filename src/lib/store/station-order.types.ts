import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationName } from './next-station.types.ts'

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
	/**
	 * The walk's next for each brief step, null when the step is done (STP-1 D7); omitted means no step was read: the
	 * strictest reading.
	 */
	stepNexts?: ReadonlyMap<number, LotStatusStation | null>
}

/** A start the walk's order refuses: the walk's next it does not follow (the verb builds its line from it). */
export type StationOrderRefusal = {
	next: LotStatusStation
	/** The walk's next for the lowest later step not done, which a later step's start waits for (STP-1 D7); its `step` is that step. */
	waiting?: LotStatusStation
}

/** A refused later step's start with the walk's next for the step it waits for (STP-1 D7). */
export type StationWaiting = {
	/** The refused start's station name, as requested. */
	station: string
	/** The refused start's step. */
	step: number
	/** The walk's next for the waiting step. */
	next: LotStatusStation
}

/** What the order check reads of a start against a next that is a check. */
export type CheckStartParams = {
	next: LotStatusStation
	station: StationName
	steps: number
	step?: number
	round?: number
	stepNexts?: ReadonlyMap<number, LotStatusStation | null>
}
