import type {
	LotStatusCheckName,
	LotStatusStationKind,
} from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LotStateName } from '../lib/store/store.types.ts'

/** The flags `lot status` takes, without the dashes. */
export const STATUS_FLAGS: readonly string[] = ['json']

/** Why `lot status` is a usage error: `{extra}` the words beyond the id. */
export const STATUS_USAGE_REASONS = {
	noId: 'lot status takes one id: none given',
	extra: 'lot status takes one id, not also {extra}',
} as const

/** The most lines the text form of `lot status` prints. */
export const STATUS_MAX_LINES = 5

/** The states whose status shows the session: its line in the text form and its block in `--json` (CB1 section 4.1). */
export const SESSION_STATUS_STATES: readonly LotStateName[] = ['working', 'input-required', 'ready']

/** The status line of a lot that changed its scope (FIX-lot-scope D7). */
export const SCOPE_STATUS_LINE = 'scope: {changes}'

/**
 * The parts of the text form's station line (33L1 D20.2): `station <what> · round <r|->/<cap|-> · effort <level|->`;
 * a station to run is named `<station> step <k> of <n>`, `<station> round <r>` or `<station>`.
 */
export const STATION_LINE = {
	line: 'station {what} · round {round}/{cap} · effort {effort}',
	none: '-',
	station: '{station}',
	stationStep: '{station} step {step} of {of}',
	stationRound: '{station} round {round}',
} as const

/** `<what>` of the station line for each other kind of the walk's answer (`none` prints no line). */
export const STATION_WHAT: Readonly<Record<Exclude<LotStatusStationKind, 'station'>, string>> = {
	check: '{check} ({why})',
	unknown: 'unknown ({why})',
	// the walk's why already reads `<station> running since <at> (run <run>)`: said once (D32)
	running: '{why}',
	snapshot: 'lot snapshot round {round}',
	question: 'question to the person ({why})',
	'handover-write': 'handover write ({why})',
	land: 'lot land ({why})',
	answer: 'answer {question}',
	none: '',
}

/** The words of each check in the station line. */
export const CHECK_WORDS: Readonly<Record<LotStatusCheckName, string>> = {
	'tdd-red': 'tdd red',
	'tdd-green': 'tdd green',
	'tdd-green-and-gate-fast': 'tdd green and gate --fast',
	'gate-fast': 'gate --fast',
	'gate-full': 'gate --full',
	contrib: 'contrib',
}
