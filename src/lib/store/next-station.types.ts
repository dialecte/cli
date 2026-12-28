import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { STATION_VERDICTS } from '../events/station-event.constants.ts'
import type { BriefEffort } from './brief.types.ts'
import type { STATION_NAMES } from './next-station.constants.ts'
import type { LotStateName } from './store.types.ts'

/** One of the loop's seven stations. */
export type StationName = (typeof STATION_NAMES)[number]

/** A verdict a station end may carry (`STATION_VERDICTS`). */
export type StationVerdict = (typeof STATION_VERDICTS)[number]

/** A check a worktree's records or step events prove. */
export type CheckName = 'tdd-red' | 'tdd-green' | 'gate-fast' | 'gate-full' | 'contrib'

/** One entry of the reader's timeline: the index is the order (`at`, then file position). */
export type TimelineEntry =
	| {
			kind: 'station.start'
			run: string
			station: string
			step?: number
			round?: number
			at: string
	  }
	| {
			kind: 'station.end'
			run: string
			station: string
			step?: number
			round?: number
			verdict?: StationVerdict
			exit?: number
			/** The hash of the worktree's state the station handed over (D29); absent in older events. */
			stateHash?: string
			/** The fingerprint of the lot's own change the end hands over; absent in older events. */
			change?: string
			/** The same over the test code alone. */
			tests?: string
			/** The key of what judged the tree it handed over (`judgedKeyOf`); absent in older events. */
			judgedKey?: string
			/** When it ended: the event's `at`. The walk ignores it. */
			at?: string
	  }
	| {
			kind: 'check'
			check: CheckName
			passed: boolean
			throwaway: boolean
			/** A run narrowed by name: it proves no whole claim (W-17). */
			narrowed?: boolean
			/** The hash of the state the check ran on (D29). */
			stateHash?: string
			/** The fingerprint of the test code a `tdd red` ran; absent when it could not be read. */
			tests?: string
			/** A `tdd green`'s: the key it was judged under, kept only while its declared mark still stands. */
			judgedKey?: string
			/** When it ended: the event's `at`, or a gate record's `result.at`. The walk ignores it. */
			at?: string
	  }
	| { kind: 'snapshot'; round: number }

/** What `nextStation` reads: pure, built by the reader of the lot's records. */
export type StationRecords = {
	/** The lot's derived state. */
	state: LotStateName
	/** The first open question's id. */
	openQuestion: string | null
	/** The brief's step count (at least 1). */
	steps: number
	effort: BriefEffort | undefined
	/**
	 * The cap of review rounds when the risk records raise it above the effort's (`riskCapOf`: a derived class or an
	 * effort line's class); undefined: the cap of the effort.
	 */
	raisedCap?: number
	/** How the repository lands its lots: a CI-first lot closes on its claim (a whole `tdd green`; the fast gate in records mode), the independent review and `lot land`, a hand-over lot on the full gate. */
	flow: 'ci-first' | 'hand-over'
	/** The package is a producer (a contrib check is needed). */
	producer: boolean
	/** A registry entry holds the lot folder. */
	registered: boolean
	/** Where checks come from; `none`: neither step events nor worktree records are readable. */
	checks: 'events' | 'records' | 'none'
	/** The worktree holds a tdd ledger or gate records. */
	worktreeRecords: boolean
	/** The review rounds a go-ahead row allows above the cap. */
	beyondCap: number[]
	/** The reopen round of each reopen transition, in order; absent: none. */
	reopenRounds?: number[]
	timeline: TimelineEntry[]
}

/** A station end the walk can place: a known station with the step or round it needs, one per run. */
export type PlacedEnd = {
	/** The end's index in the timeline. */
	position: number
	station: StationName
	step: number | null
	round: number | null
	verdict: StationVerdict | undefined
	exit: number | undefined
	/** The index of its run's start in the timeline; null for an end recorded alone. */
	start: number | null
	/** The state hash of the tree the station handed over (D29); undefined in older events. */
	stateHash: string | undefined
	/** The fingerprint of the test code the end hands over; undefined in older events. */
	tests: string | undefined
}

/** Who makes a claim a check proves: an implementer, or a fixer (a review round's or the independent review's). */
export type ClaimRole = 'implementer' | 'fixer'

/** A check entry that may count: never a throwaway; with the state hash it ran on, when known (D29). */
export type CheckPoint = {
	position: number
	passed: boolean
	stateHash: string | undefined
	/** A `tdd red`'s: the fingerprint of the test code it ran. */
	tests: string | undefined
	/** A `tdd green`'s: the key it was judged under, while it stands. */
	judgedKey: string | undefined
}

/** A start with no end anywhere in the timeline. */
export type OpenStart = Extract<TimelineEntry, { kind: 'station.start' }>

/** What one pass over the timeline finds, indexed by position for the walk. */
export type TimelineIndex = {
	/** The step stations' ends, by step. */
	stepEnds: Map<number, PlacedEnd[]>
	/** The round stations' ends of the review rounds, by round. */
	roundEnds: Map<number, PlacedEnd[]>
	/** The `independent-reviewer` ends. */
	independentEnds: PlacedEnd[]
	/** The `fixer` ends that follow an independent review's `fix-then-repass`. */
	independentFixerEnds: PlacedEnd[]
	/** The non-throwaway entries of each check, in order. */
	checks: Map<CheckName, CheckPoint[]>
	/** The rounds with a snapshot. */
	snapshots: Set<number>
	/** The positions of every start and end of an edit station, ascending. */
	editPositions: number[]
	/** The position of the last non-throwaway `tdd green` that named its tests; null when none. */
	namedGreen: number | null
	/** The position of the last `tdd red`, or `tdd green` that did not pass, named runs counted; -1 when none. */
	spoiledAt: number
	/** The latest start, when its run has no end: only a later start supersedes it. */
	running: OpenStart | null
	/** Whether the timeline holds any station start or end. */
	stationRecorded: boolean
	unplaced: number
	noEnd: string[]
}

/** What every phase of the walk reads. */
export type StationWalk = { records: StationRecords; index: TimelineIndex }

/** A review round's outcome: the next station inside it, or the round approved or fixed and checked. */
export type RoundOutcome = LotStatusStation | 'approved' | 'fixed' | PassedRound

/** A round whose reviewer ended without a word of its row: it reviewed nothing, the loop takes the next round. */
export type PassedRound = { passed: PlacedEnd }

/** The `why` values of a template, by placeholder. */
export type WhyValues = Record<string, string | number>
