import { HYGIENE_BASELINE_MOVED_KIND } from '../worktree/worktree.constants.ts'
import { ORDERED_FIELD, RUNNER_FIELD, UNCHECKED_FIELD } from './station-event.constants.ts'

import type { EventFieldsByKind } from './event.types.ts'

/** The most bytes one event line may hold. */
export const EVENT_LINE_LIMIT = 4_096

/** A cli event's lists are cut after this many entries. */
export const CUT_LIST_LIMIT = 40

/** A cli event's strings are cut after this many characters. */
export const CUT_STRING_LIMIT = 200

/** The schema version every event line carries. */
export const EVENT_SCHEMA = 1

/** What an event's ISO time loses in its id: the separators and the final `Z`. */
export const EVENT_ID_TIME_SEPARATORS = /[-:.Z]/g

/** The mode of an events file the writer makes: 0644, written by its owner, read by anyone. */
export const EVENT_FILE_MODE = 0o644

/** The fields every event may carry, whatever its kind (the envelope, and `cut` on a cut cli event). */
export const ENVELOPE_FIELDS: readonly string[] = [
	'schema',
	'id',
	'at',
	'lot',
	'kind',
	'by',
	'pid',
	'cli',
	'worktreeCli',
	'simulated',
	'hostEvent',
	'cut',
]

/** The fields a station event may carry beside the envelope (spec 4, "Station events"). */
const STATION_FIELDS: readonly string[] = [
	'run',
	'station',
	'step',
	'round',
	'attempt',
	'agent',
	'executor',
	'reopen',
	'vendor',
	'model',
	'tier',
	'effort',
	'session',
	'skills',
	'tokens',
	'money',
	'duration',
	'exit',
	'verdict',
	'suites',
	// `started` only on a legacy end recorded alone (no start to take it from); no new end carries it
	'started',
]

/** The fields a station start may carry: the station fields, the `ordered` mark the cli writes (NXT-1 D2), the runner's `runner` attestation, why its check could not be made (`unchecked`), the state hash of the worktree at its start with the tree id behind it and the lot base, and, on a judging or reopening start, the change and tests fingerprints of what it reads. */
const STATION_START_FIELDS: readonly string[] = [
	...STATION_FIELDS,
	ORDERED_FIELD,
	RUNNER_FIELD,
	UNCHECKED_FIELD,
	'stateHash',
	'stateTree',
	'lotBase',
	'change',
	'tests',
]

/** The fields a station end may carry: a start's, the state hash of the worktree it handed over (D29) with the tree id behind it, the change and tests fingerprints of what it hands over, the ledger's entry count and tail fingerprint at the end (FRZ-W), the runner's `runner` attestation, and why its check could not be made (`unchecked`). */
const STATION_END_FIELDS: readonly string[] = [
	...STATION_FIELDS,
	'stateHash',
	'stateTree',
	'lotBase',
	'change',
	'tests',
	'ledgerEntries',
	'ledgerTail',
	// the key of what judged the tree the end hands over
	'judgedKey',
	RUNNER_FIELD,
	UNCHECKED_FIELD,
]

/** The error of a change that cannot be measured: with no base branch it would read as empty. */
export const OWN_CHANGE_NO_BASE =
	'no base branch is found to measure the change from: name it in "dialecte.baseBranch" of package.json'

/** The fields a step event may carry beside the envelope (spec 4, "Step events"). */
const STEP_FIELDS: readonly string[] = [
	'run',
	'step',
	'heavy',
	'worktree',
	'throwaway',
	'exit',
	'outcome',
	'durationMs',
	'stateHash',
	// a `tdd red`: the fingerprint of the test code it ran
	'tests',
	'reuse',
	'parts',
	'partsTotal',
	'partsFailedTotal',
	// the check key of the record a gate, contrib or commit-hook run wrote
	'key',
	// a rehearsal's lots: each lot's tree and its decision
	'lots',
	// a gate or contrib run given --no-reuse: a deliberate re-run
	'noReuse',
	// a `tdd green` named a test file or a case: it proves no whole claim
	'narrowed',
	// a `tdd green`: the key and the declared mark it was judged under
	'judged',
	// the state trees around a gate or commit-hook run's generators, when they changed a file
	'generated',
]

/**
 * The kinds a reader knows, each with the fields it may carry beside the envelope. `ask.*` is known by its prefix.
 * The reader counts a field unknown when no kind here holds it.
 */
export const EVENT_FIELDS_BY_KIND: EventFieldsByKind = {
	'station.start': STATION_START_FIELDS,
	'station.end': STATION_END_FIELDS,
	'step.start': STEP_FIELDS,
	'step.end': STEP_FIELDS,
	'step.foreign': ['step', 'worktree'],
	'step.wait': ['step', 'waitedMs'],
	folder: ['action', 'path', 'branch', 'tip', 'durationMs'],
	[HYGIENE_BASELINE_MOVED_KIND]: ['from', 'to'],
	// `lot scope` writes one per change of a lot's scope (FIX-lot-scope D6)
	'scope.changed': ['op', 'paths'],
	// `lot keep` and `lot unkeep` write one per keep line (KEEP 3.3)
	'keep.changed': ['op', 'reason'],
	// `lot forecast` writes one per forecast run: the verdict counts and the time spent (33CO CO2a)
	forecast: ['run', 'trigger', 'verdict', 'verdicts', 'durationMs'],
	// `lot session <id> start` writes one per session it starts (CB1 section 2)
	'lot.session-started': ['hosts'],
	// `lot renew` writes one per recorded renewal (CB1 section 2)
	'lot.renew-due': ['reason', 'due', 'steps', 'rounds', 'forced', 'partial', 'running'],
}

/** Every field a reader knows: the envelope's and those of every known kind (a field is unknown when none holds it). */
export const KNOWN_EVENT_FIELDS: ReadonlySet<string> = new Set([
	...ENVELOPE_FIELDS,
	...Object.values(EVENT_FIELDS_BY_KIND).flat(),
])

/** A review throwaway's folder name, `<lot name>-round-<n>`: the lot's name in the first group. */
export const THROWAWAY_LOT_NAME_PATTERN = /^(.+)-round-\d+$/

/** The read errors that mean no events file: nothing at its path, or a folder standing there. */
export const NO_EVENTS_FILE_CODES: readonly string[] = ['ENOENT', 'EISDIR']

/** The prefix of K's ask kinds: known to the reader, their payload fields not checked (K owns them). */
export const ASK_KIND_PREFIX = 'ask.'

/** The kinds that open a run: a start, paired with its end by `run`. */
export const RUN_START_KINDS: readonly string[] = ['station.start', 'step.start']

/** The prefix of the host's station kinds (`station.start`, `station.end`). */
export const STATION_KIND_PREFIX = 'station.'

/** Which half of a station run each station kind records. */
export const STATION_PHASE_BY_KIND: ReadonlyMap<string, 'start' | 'end'> = new Map([
	['station.start', 'start'],
	['station.end', 'end'],
])

/** The fields a `not checked` row reads from a station event, in the order the reader takes them. */
export const UNCHECKED_EVENT_FIELDS = ['station', 'run', UNCHECKED_FIELD] as const

/** The prefix of the cli's step kinds (`step.start`, `step.end`, `step.foreign`, `step.wait`). */
export const STEP_KIND_PREFIX = 'step.'

/** The kind of a step's wait for the machine: it waited `waitedMs` before its `at`. */
export const STEP_WAIT_KIND = 'step.wait'

/** The kind of a step run in a worktree whose link names this lot but which is not its worktree. */
export const STEP_FOREIGN_KIND = 'step.foreign'

/** The kind of a folder action (trash, park, branch delete). */
export const FOLDER_KIND = 'folder'

/** The kinds that close a run. */
export const RUN_END_KINDS: readonly string[] = ['station.end', 'step.end']

/**
 * How `lot report` names a lot kept on purpose (KEEP 3.6): the label of its kept line and the prefix of the keep text
 * that label replaces; a `lot report --kept` line's keep part, its items, the count, none, and the next of a kept lot
 * whose identity does not read.
 */
export const KEPT_REPORT_TEXTS = {
	label: 'kept',
	since: 'kept since {day} by {by}: {reason}',
	line: '{lot}  {state}  {keep}  · worktree {worktree} · branch {branch}',
	count: '{count} kept lot(s)',
	none: 'no kept lot',
	identityNext: 'repair identity.json by hand, then: {next}',
} as const

/** The leading word of a keep text the report's `kept` label stands for (`kept by decision: ...`, `kept: ...`). */
export const KEPT_TEXT_PREFIX = /^kept:?\s+/

/** Whether a kept lot's own item is still there, as `lot report --kept` names it. */
export const PRESENT = 'present' as const
export const GONE = 'gone' as const
export const UNKNOWN_PRESENCE = 'unknown' as const
