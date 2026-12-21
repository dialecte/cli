import type { HostAdapter } from '../src/lib/host/host.types.ts'
import type {
	StationRecords,
	StationVerdict,
	TimelineEntry,
} from '../src/lib/store/next-station.types.ts'
import type { RecordingHost, RefusableCall } from './land-lot.types.ts'
import type { LandingLot } from './landing-lot.types.ts'

/** A folder of a lot the Givens write records into. */
export type LotFolder = { lotFolder: string }

/** A lot with a worktree: what `writeRound` hashes and reads the HEAD of; `name` is the lot's name (`LOT_NAME` when left out). */
export type RoundLot = LotFolder & { worktree: string; name?: string }

/** A lot landed through its change request by a real `lot land`: the lot, the host it landed with (kept), its landed head. */
export type LandedStartedLot = {
	lot: LandingLot
	recording: RecordingHost
	head: string
}

/** What `startIn` runs: the words after `lot station <lot>`, the clock and the host. */
export type StartInParams = {
	lot: { worktree: string; name?: string }
	words: string[]
	now?: Date
	host?: HostAdapter
}

/** What `writeReopen` appends. Everything but the lot has a default. */
export type WriteReopenParams = {
	lot: LotFolder
	reason?: string
	/** The reopen round; the highest snapshot round + 1 when left out. */
	round?: number
	at?: string
	step?: number
	station?: string
}

/** What `writeRound` writes: the round's snapshot, and a reviewer start/end pair when a verdict is given. */
export type WriteRoundParams = {
	lot: RoundLot
	round: number
	verdict?: StationVerdict
	at?: string
}

/** One move of a lot's walk, in order: a station run, a check, a snapshot. */
export type WalkMove =
	| { station: string; step?: number; round?: number; verdict?: StationVerdict }
	| { check: 'tdd-red' | 'tdd-green' | 'gate-fast' | 'gate-full'; passed?: boolean }
	| { snapshot: number }

/** The records of a pure walk row: the moves, and any `StationRecords` field over the CI-first working defaults. */
export type WalkRecordsParams = Partial<Omit<StationRecords, 'timeline'>> & {
	moves?: WalkMove[]
	timeline?: TimelineEntry[]
}

/** What the host of an approvable change request says. */
export type ReopenHostParams = {
	head: string
	state?: 'open' | 'merged' | 'closed'
	draft?: boolean
	queued?: boolean
	/** The host answers the reads `lot approve` makes (green checks on the head, the queue kind). */
	approvable?: boolean
	refusals?: Partial<Record<RefusableCall, string>>
}
