import {
	ORDERED_FIELD,
	RUNNER_FIELD,
	STATION_COUNT_FIELDS,
} from '../lib/events/station-event.constants.ts'

import type { LotStateName } from '../lib/store/store.types.ts'

/** The lot states a station start is refused on; an end is accepted in every state (a late notice still counts). */
export const STATION_START_REFUSED_STATES: readonly LotStateName[] = [
	'committed',
	'canceled',
	'failed',
]

/**
 * The fields a retry or an `--event` repeat does not compare: the envelope the cli makes, the cli-made `run`,
 * `started` of an end recorded alone, the state hash the cli reads at an end (D29), the ledger count and tail it reads there (FRZ-W), and the `ordered` mark the cli
 * writes on a start the walk's order accepted (NXT-1 D2), and the `runner` attestation the runner's call gives. Every other field is host-given.
 */
export const NOT_HOST_GIVEN_FIELDS: readonly string[] = [
	'schema',
	'id',
	'at',
	'pid',
	'cli',
	'worktreeCli',
	'simulated',
	'lot',
	'by',
	'run',
	'started',
	'stateHash',
	'stateTree',
	'ledgerEntries',
	'ledgerTail',
	ORDERED_FIELD,
	RUNNER_FIELD,
]

/** The verb word of `lot station`, as the verb place table names it. */
export const STATION_VERB_WORD = 'station'

/** The form word of `lot station <id> skip <station>` (NXT-1 D2). */
export const SKIP_FORM = 'skip'

/** The fields that pair an end without `--run` with its start, and a retry with the end it repeats. */
export const STATION_PAIRING_FIELDS: readonly string[] = ['station', ...STATION_COUNT_FIELDS]

/** The skill file inside a synced skill folder. */
export const SKILL_FILE_NAME = 'SKILL.md'

/** The refusals of `lot station`; `{verb}` the verb of the command, then the names each line gives. */
export const STATION_REFUSALS = {
	faults: '{verb}: refused',
	overLimit: '{verb}: refused: {message}',
	eventAlready: '{verb}: --event {event} is the event {id} already, with other fields',
	closedLot: '{verb}: the lot {lot} is {state}: no station starts on it',
	runUnknown: '{verb}: --run {run} names no start of the lot {lot}',
	runOtherKey: '{verb}: --run {run} is the start {id} of another station, step, round or attempt',
	endAlready: '{verb}: the run {run} has the end {id} already, with other fields',
	severalOpen: '{verb}: {count} starts of {station} are open: give --run <run>',
} as const

/** The status and write-error lines of `lot station`; `alone` is the suffix of an end recorded with no open start. */
export const STATION_LINES = {
	writeFailed: '{verb}: the event could not be written in {file}: {message}',
	already: '{verb}: {lot} {station} {phase}: already recorded, run {run}',
	started: '{verb}: {lot} {station} started, run {run}',
	ended: '{verb}: {lot} {station} ended, run {run}',
	alone: ' (no open start: recorded alone)',
} as const
