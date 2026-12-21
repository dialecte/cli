import { STATE_EXCLUDED_PATTERN } from '../gate-records/gate-records.constants.ts'
import { computeStateHash } from '../gate-records/state-hash.ts'
import { listStatusPaths } from '../review-rounds/worktree-state.ts'

import type { TimelineEntry } from '../store/next-station.types.ts'
import type {
	HandedOver,
	HandedOverParams,
	HandedOverRead,
	HashedEntry,
} from './handed-over.types.ts'

/**
 * The state the lot's last station or check handed over (the latest entry of the walk's own timeline that carries a
 * state hash), against the worktree now: partial when its hash differs; with no hash recorded, partial when git lists
 * a changed path the state hash does not leave out. A worktree that cannot be read answers why.
 */
export function handedOverOf(params: HandedOverParams): HandedOver {
	try {
		const current = computeStateHash(params.worktree)
		const uncommitted = listStatusPaths(params.worktree).paths.filter(
			(path) => !STATE_EXCLUDED_PATTERN.test(path),
		).length
		const handing = params.timeline.filter(carriesHash).at(-1)
		const recorded = handing?.stateHash ?? null
		return {
			partial: recorded === null ? uncommitted > 0 : recorded !== current,
			current,
			recorded,
			last: handing === undefined ? null : lastOf({ entry: handing }),
			uncommitted,
		}
	} catch (error) {
		const why = error instanceof Error ? error.message : String(error)
		return { unreadable: `${params.worktree}: ${why}` }
	}
}

/** An entry that ended a station or a counted check and carries the hash of the state it handed over. */
function carriesHash(entry: TimelineEntry): entry is HashedEntry {
	if (entry.kind === 'check') return !entry.throwaway && entry.stateHash !== undefined
	return entry.kind === 'station.end' && entry.stateHash !== undefined
}

/** The entry that handed the state over: its kind, its time, and the station of a station end. */
function lastOf(params: { entry: HashedEntry }): NonNullable<HandedOverRead['last']> {
	const { entry } = params
	return entry.kind === 'station.end'
		? { kind: 'station.end', at: entry.at ?? '', station: entry.station }
		: { kind: 'check', at: entry.at ?? '' }
}
