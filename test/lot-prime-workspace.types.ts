import type { StationLot } from './lot-station-workspace.types.ts'

/** A real lot whose worktree changed after its test-writer handed it over, and the two state hashes. */
export type PartialLot = {
	lot: StationLot
	/** The state hash the test-writer's end recorded. */
	handed: string
	/** The state hash of the worktree now. */
	now: string
}
