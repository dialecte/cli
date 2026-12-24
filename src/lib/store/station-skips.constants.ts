import type { StationName } from './next-station.types.ts'

/** The version of a `station-skips.jsonl` line. */
export const STATION_SKIP_SCHEMA = 1 as const

/**
 * The stations a person may skip (NXT-1 D2, Q1): the step's test review (by `--step`) and a round's review (by
 * `--round`); an edit station, the adjudicator and the independent reviewer are never skipped.
 */
export const SKIPPABLE_PLACES = {
	'test-reviewer': 'step',
	reviewer: 'round',
} as const satisfies Partial<Record<StationName, 'step' | 'round'>>

/** The stations a person may skip, from `SKIPPABLE_PLACES`. */
export const SKIPPABLE_STATIONS = Object.keys(SKIPPABLE_PLACES) as readonly StationName[]

/** The keys a line may hold (`station-skip.schema.json`): its place is `step` or `round`, never both. */
export const STATION_SKIP_KEYS = [
	'schema',
	'at',
	'station',
	'step',
	'round',
	'by',
	'reason',
] as const

/** The most bytes a `station-skips.jsonl` line may hold (one atomic append). */
export const STATION_SKIP_LINE_LIMIT = 4_096

/** The longest skip reason, in characters. */
export const STATION_SKIP_REASON_LIMIT = 200

/** The run a skip stands as in the walk's timeline: `skip-<n>`, its line's place in the file from 1. */
export const SKIP_RUN_PREFIX = 'skip-'

/** The order of a skip against a check or a start of the same time: after it (NXT-1 D3). */
export const SKIP_RANK = 2

/** How `lot status`, `lot report` and the card name a skip, and a skips file whose lines do not all read. */
export const STATION_SKIP_TEXTS = {
	skipped: 'skipped {station} {place} {count} (by {by}: {reason})',
	unreadable: '{file} holds {count} line(s) that do not read',
	label: 'skips',
} as const
