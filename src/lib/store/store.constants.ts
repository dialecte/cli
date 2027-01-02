import { RETIREMENTS_FILE } from './retirements.constants.ts'

import type { LotExitVersion } from '../../factory/json-schema/generated/lot-exit.schema.generated.ts'
import type {
	LotStatusCheckName,
	LotStatusPosition,
	LotStatusQuestionAudience,
	LotStatusRefusalRule,
} from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LotStateName, StoreFileNames } from './store.types.ts'

/** The names inside a lot folder that the store itself writes. */
export const STORE_FILES: StoreFileNames = {
	brief: 'brief.json',
	plan: 'plan.md',
	scenario: 'scenario.json',
	identity: 'identity.json',
	transitions: 'transitions',
	answers: 'answers',
	asks: 'asks',
	events: 'events.jsonl',
	// reserved: `lot export` adds them to a copy (the lot's `cards.log` lines, its registry entry)
	cardsLog: 'cards.log',
	registry: 'registry.json',
	// `lot verify` appends the late fixes' verifications here (33L1 D19)
	verify: 'verify.jsonl',
	// `lot start`, `lot risk`, `lot snapshot` and `handover write` append the effort and the derived class here (33L1 D10)
	risk: 'risk.jsonl',
	// `lot scope` appends a started lot's scope changes here; the brief stays as published (FIX-lot-scope)
	scopeChanges: 'scope-changes.jsonl',
	// `lot start --keep`, `lot keep` and `lot unkeep` append the lot's keep decisions here (KEEP)
	keep: 'keep.jsonl',
	// the repository half of the lot's settings pin, appended at its start and at each station start
	settings: 'settings.jsonl',
	// `lot station skip` appends a person's skip of the walk's next review here (NXT-1 D2)
	stationSkips: 'station-skips.jsonl',
	// the review's public rows, written whole by `lot finding`, `lot decide`, `lot verify` and a review station's end
	review: 'review.jsonl',
	// the plan entry the lot carries out, found and published by `lot start`
	planEntry: 'plan-entry.json',
	// the tests' public record, its tdd part written by `tdd green`, its gate part by the gate
	tests: 'tests.json',
	// `tdd red` and `tdd green` keep each run here, one file per run (DET-1)
	tddRuns: 'tdd-runs',
	// `lot start` / `lot scope --overlap-ok` append the overlaps the lot accepted, with who and why (FIX-overlap-ok)
	overlaps: 'overlaps.jsonl',
	// `lot approve` appends each approval here: who, why, the head and change request approved
	approvals: 'approvals.jsonl',
	// `lot review --comments` appends each change request comment it made a finding of: the comment and the finding's id
	pulledComments: 'pulled-comments.jsonl',
	// `lot forecast` appends one line per comparison of a run, the run in one write (33CO CO2a)
	forecast: 'forecast.jsonl',
	// `lot design` appends each recorded design, approval and waiver here (DESIGN-GATE)
	design: 'design.jsonl',
	// `lot design --from` copies each recorded content here, as `<sha256>.md`: the text approved survives its source
	designCopies: 'design',
	// `lot design --approve` copies each saved review it rests on here, as `<sha256>.md`: the review survives its source
	designReviews: 'design-reviews',
	// `lot start` records the shared areas its base declares here (DESIGN-GATE)
	baseDeclared: 'base-declared.json',
	// `lot start --from` records the canceled lot it carries receipts from here (FIX-receipt-carry-over)
	carry: 'carry.json',
	// `lot start --from` copies the source's ledger and lot file into this folder, as `ledger.json` and `lot.json`
	carryCopies: 'carry',
	// every send of the change request text appends the hashes of the lines it sent above the kept heading here
	sentBody: 'sent-body.jsonl',
	// `lot accept` appends each accept with the evidence it rests on here, `tdd red` / `tdd green` its confirmations
	accepts: 'accepts.jsonl',
	// `lot revised` appends each revision with the test-writer station run it was made in here
	revisions: 'revisions.jsonl',
	// `lot gone <case> --by` appends each retirement of a red that left its test file here
	retirements: RETIREMENTS_FILE,
}

/** The folder of the store in the repository's git common folder. */
export const STORE_FOLDER = 'dialecte-lots'

/** The folder beside the store, in the git common folder, that holds the damaged lots a stop moved aside. */
export const ASIDE_FOLDER = 'dialecte-lots-aside'

/** The record a stop writes into a lot folder it moved aside; beside a moved link it is `<name>.stopped.json`. */
export const STOPPED_FILE = 'stopped.json'
export const STOPPED_LINK_SUFFIX = '.stopped.json'

/** The number of a lot's own name in the aside folder; a taken name gets the next one appended (`<name>-2`, ...). */
export const BARE_NAME_NUMBER = 1

/** The name of a lot folder: the index's digits, a dash, the rest (a `.tmp-` folder being built is hidden: none). */
export const LOT_FOLDER_NAME_PATTERN = /^\d+-.+$/

/** A transition's file name inside `transitions/`: six digits. */
export const TRANSITION_FILE_PATTERN = /^\d{6}\.json$/

/** The digits of a transition's file name. */
export const TRANSITION_NUMBER_WIDTH = 6

/** The extension of a record file. */
export const RECORD_EXTENSION = '.json'

/** The `name` of the error a store write refuses with (a command turns it into exit 2). */
export const STORE_REFUSAL = 'StoreRefusal'

/** The highest transition number. */
export const TRANSITION_CEILING = 999_999

/** How the numbers of a refusal are written (`1,000,000`). */
export const NUMBER_LOCALE = 'en-US'

/** The infix of a temporary name: `<final name>.tmp-<pid>-<n>` for a file, `.<name>.tmp-<pid>` for a folder. */
export const TEMPORARY_INFIX = '.tmp-'

/**
 * What follows the final name in a temporary file of a writer (`<final name>.tmp-<pid>-<n>`), anchored at both
 * ends; the first group is the writer's pid.
 */
export const TEMPORARY_FILE_SUFFIX_PATTERN = /^\.tmp-(\d+)-\d+$/

/** A lot folder being built: `.<name>.tmp-<pid>`; the first group is the builder's pid. */
export const TEMPORARY_FOLDER_PATTERN = /^\..+\.tmp-(\d+)$/

/** The mode of a record published read-only. */
export const READ_ONLY_MODE = 0o444

/** The error codes of a file system that makes no hard link. */
export const HARD_LINK_UNSUPPORTED_CODES: readonly string[] = ['EPERM', 'ENOTSUP']

/** The mode of a file published writable. */
export const WRITABLE_MODE = 0o644

/** The permission bits of a mode. */
export const PERMISSION_BITS = 0o777

/** Why a file the store replaces whole is refused when it is a symbolic link; the path follows. */
export const REPLACED_LINK_REFUSAL = 'refused to replace a symbolic link'

/** The entry of a `.git` file pointing to the git folder of a linked worktree. */
export const GITDIR_LINE_PATTERN = /^gitdir:\s*(.+?)\s*$/m

/** The `.git` entry a repository's work tree holds, and the file of a git folder naming its common folder. */
export const GIT_ENTRY = '.git'
export const COMMONDIR_FILE = 'commondir'

/** What a git common folder holds, by which a `dialecte-lots` folder is told from a look-alike. */
export const COMMON_FOLDER_FILE = 'HEAD'
export const COMMON_FOLDER_FOLDERS: readonly string[] = ['objects', 'refs']

/** The variable naming the state folder, and the state folder below the home folder when it is unset, empty or relative. */
export const STATE_HOME_VARIABLE = 'XDG_STATE_HOME'
export const DEFAULT_STATE_SEGMENTS: readonly string[] = ['.local', 'state']

/** The user's store list below the state folder. */
export const STORE_LIST_SEGMENTS: readonly string[] = ['dialecte', 'lot-stores']

/** What ends a line: of the store list, of a message a lot verb answers. */
export const LINE_SEPARATOR_PATTERN = /\r?\n/

/** What joins a message's lines when JSON holds it on one line. */
export const REFUSAL_LINE_SEPARATOR = '; '

/** The link a lot's worktree holds to its lot folder, below the worktree. */
export const LOT_LINK_SEGMENTS: readonly string[] = ['.dialecte', 'lot']

/** An index alone, and a full name (four digits or more, a dash, the rest). */
export const INDEX_ID_PATTERN = /^\d+$/
export const FULL_NAME_ID_PATTERN = /^\d{4,}-.+/

/** A word of an id's shape: an index or a full name. */
export const ID_PATTERNS: readonly RegExp[] = [INDEX_ID_PATTERN, FULL_NAME_ID_PATTERN]

/** The name of a review throwaway: its lot's name and `-round-<n>`. */
export const THROWAWAY_NAME_PATTERN = /-round-\d+$/

/**
 * The commands a lot's state calls for next (33S section 7, D18), and the real start a dry run calls for; `{name}`
 * is the lot's full name, `{question}` a question id, `{handover}` a registry name, `{brief}` a shell-quoted path.
 */
export const NEXT_COMMANDS = {
	start: 'dialecte lot start {brief}',
	simulatedStart: 'dialecte lot start {brief} --simulate {scenario}',
	wait: 'dialecte lot wait {name}',
	simulated: 'dialecte lot wait {name} --timeout 60',
	answer: 'dialecte lot answer {name} {question} "<answer>"',
	answerPerson: 'dialecte lot answer {name} {question} "<answer>" --by <who>',
	result: 'dialecte lot result {name}',
	show: 'dialecte handover show {handover}',
	run: 'dialecte handover run {handover}',
	stop: 'dialecte lot stop {name} --reason <text>',
	close: 'dialecte lot close {handover}',
	prune: 'dialecte lot prune {name}',
	land: 'dialecte lot land {name}',
	// the one next of a lot kept on purpose (KEEP 3.6)
	unkeep: 'dialecte lot unkeep {name} --by <who> --reason <text>',
	// the driving session's verbs (CB1 section 4.1, D9)
	prime: 'dialecte lot prime {name}',
	renew: 'dialecte lot renew {name}',
	sessionStart: 'dialecte lot session {name} start',
} as const

/**
 * The commands of the next station `lot status` names for a real working lot (33L1 D14): `{name}` is the lot's full
 * name, `{station}` a station, `{step}`, `{round}` numbers, `{run}` a run id.
 */
export const STATION_NEXT_COMMANDS = {
	start: 'dialecte lot station {name} start {station}',
	step: ' --step {step}',
	round: ' --round {round}',
	end: 'dialecte lot station {name} end {station} --run {run}',
	verdict: ' --verdict <{words}>',
	snapshot: 'dialecte lot snapshot {name} --round {round}',
	beyondCap: 'dialecte lot snapshot {name} --round {round} --beyond-cap --by <who> --reason <text>',
} as const

/** The command of each check the next station asks for (33L1 D14). */
export const CHECK_NEXT_COMMANDS: Readonly<Record<LotStatusCheckName, string>> = {
	'tdd-red': 'dialecte tdd red',
	'tdd-green': 'dialecte tdd green',
	'tdd-green-and-gate-fast': 'dialecte tdd green && dialecte gate --fast',
	'gate-fast': 'dialecte gate --fast',
	'gate-full': 'dialecte gate --full',
	contrib: 'dialecte contrib',
}

/**
 * The states a lot reports, in order: the engine's written states, then the derived `input-required` and
 * `committed`. A damaged or moved-aside lot folder is not a lot state. `LotStateName` is derived from this list.
 */
export const LOT_STATE_NAMES = [
	'working',
	'ready',
	'failed',
	'canceled',
	'input-required',
	'committed',
] as const

/** The states of a closed lot: it keeps nothing and holds no scope (33S section 11); read through `isClosedState`. */
export const CLOSED_STATES: readonly LotStateName[] = ['committed', 'canceled']

/** Why `worktree prune` and `lot close` keep a worktree an open lot names. */
export const LOT_KEEP_REASON = 'lot {name} {state}'

/**
 * The states of a lot that takes no more work: no question, no answer, no scope or risk change; read through
 * `isTerminalState`. A failed lot is terminal but not closed: it keeps its worktree and, unless it failed by an overlap,
 * its scope.
 */
export const TERMINAL_STATES: readonly LotStateName[] = ['canceled', 'failed', 'committed']

/** The longest question text, question details and answer, in characters (33S section 4). */
export const QUESTION_TEXT_LIMIT = 500
export const QUESTION_DETAILS_LIMIT = 4000
export const ANSWER_LIMIT = 2000

/** A question id: `q` and its number. */
export const QUESTION_ID_PREFIX = 'q'

/**
 * A question id, as a record holds it and as an answer's file name holds it (`q<k>.json`): `q<k>`, `k` 1 or more,
 * no leading zero. The one pattern of an id.
 */
export const QUESTION_ID_PATTERN = /^q[1-9]\d*$/

/** Who a question asks, keyed by name: exactly the schema's `questionAudience`. */
export const QUESTION_AUDIENCE_NAMES = { caller: 'caller', person: 'person' } as const satisfies {
	readonly [Audience in LotStatusQuestionAudience]: Audience
}

/** A time as the store writes it (`Date.prototype.toISOString`): the one shape a record's time may hold. */
export const STORE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

/** A lot's index as its identity holds it: digits only. */
export const LOT_INDEX_PATTERN = /^\d+$/

/**
 * Why a lot's records read as damaged (validated once, on read): fixed words, never a field of the record, so
 * nothing forged reaches a line.
 */
/** Beside `brief.json`: the brief `lot brief` writes before its transition, moved into place after it. */
export const NEXT_BRIEF_SUFFIX = '.next'

export const RECORD_DAMAGE_REASONS = {
	index: 'identity.json holds an index that is not digits',
	created: 'identity.json holds a created time the store does not write',
	questionId: 'a transition holds a question id that is no q<k>',
	audience: 'a transition holds a question audience that is neither caller nor person',
	position: 'a transition holds a position whose step, of or round is no non-negative integer',
	at: 'a transition holds a time the store does not write',
	answerName: 'an answer file is named after no question id (q<k>.json, k 1 or more)',
	answerQuestion: 'an answer file names another question than its file name',
	entryState: 'the registry entry naming the lot holds an unknown state',
	entryWritten: 'the registry entry naming the lot holds a written time the store does not write',
	marker: 'a hand-over marker holds a time the store does not write',
	scenario:
		'scenario.json is no scenario the simulator plays (unreadable, no steps, or a step it cannot play)',
	identityUnreadable: 'identity.json is missing or does not read as a lot identity',
	identityName: 'identity.json names another lot than its folder',
	effortLevel: 'identity.json holds an effort level other than low, medium or high',
	brief: 'brief.json is not the brief its start or its last lot brief recorded',
} as const

/**
 * How an overlap names a damaged lot (P2.2), what it says of one whose scope cannot be read, and what joins the
 * pairs of entries that meet.
 */
export const DAMAGED_OVERLAP_LABEL = '{name} (damaged: {reason})'
export const SCOPE_UNREADABLE = 'its scope cannot be read: it holds every path'
export const MET_PAIRS_SEPARATOR = '; '

/** What every reader prints of a damaged lot (P2.3): its state with the reason, then the stop to run. */
export const DAMAGED_TEXTS = {
	state: '{name} damaged: {reason}',
	next: 'next: {command}',
} as const

/** Why a damaged lot takes no answer nor question: `{takes}` what it would have taken, `{stop}` the stop to run. */
export const DAMAGED_LOT_REFUSAL =
	'the lot {name} is damaged ({reason}): it takes no {takes}; next: {stop}'

/** The `schema` every document of the status, wait, stop, answer and exit verbs prints under `--json`. */
export const LOT_JSON_SCHEMA: LotExitVersion = 1

/** The state a damaged lot reads as, and the state of a damaged lot a stop moved aside. */
export const DAMAGED_STATE = 'damaged' as const
export const MOVED_ASIDE_STATE = 'moved-aside' as const

/** Who answers a caller question when `--by` is left out; a person's answer never takes it. */
export const CALLER = 'caller'

/** The option naming who answers or stops, as the refusals of its rule name it. */
export const BY_OPTION = '--by'

/** The position of a lot with no transition yet: no station has run. */
export const NO_POSITION: LotStatusPosition = { step: 0, of: 0, station: null, round: null }

/** The reason of a question transition; `{id}` is the question's id. */
export const QUESTION_REASON = 'question {id} asked'

/** The station whose steps a scenario plays at round 1 (every other step is at no round). */
export const ROUND_STATION = 'reviewer'

/** Who publishes the transitions a simulated lot plays (`cause.by`). */
export const SIMULATOR = 'simulator'

/**
 * The reasons of the transitions a simulated lot plays, by what caused them; `{station}` is the step's station,
 * `{question}` the id of the question answered.
 */
export const SIMULATED_REASONS: Readonly<
	Record<'station' | 'limit' | 'fail' | 'ready' | 'answer', string>
> = {
	station: 'the {station} ran (simulated)',
	limit: 'the {station} reached its limit (simulated)',
	fail: 'the full gate failed (simulated)',
	ready: 'the hand-over is ready (simulated)',
	answer: '{question} answered, the {station} ran (simulated)',
}

/**
 * The pause before the one re-read of a lot whose only evidence of `canceled` is `abandoned.json` (33S section 4,
 * the residual seam of row 2), and how often `lot wait` reads a real lot, in milliseconds.
 */
export const REREAD_PAUSE_MS = 100
export const POLL_MS = 1000

/** The milliseconds of a second, for `--timeout <seconds>`. */
export const MILLISECONDS_PER_SECOND = 1000

/** The brief checks a simulated start records in `wouldRefuse` instead of refusing (33S section 5). */
export const SIMULATED_FINDING_RULES: readonly LotStatusRefusalRule[] = ['overlap', 'branch-exists']

/** The variable naming the data folder, and the data folder below the home folder when it is unset or empty. */
export const DATA_HOME_VARIABLE = 'XDG_DATA_HOME'
export const DEFAULT_DATA_SEGMENTS: readonly string[] = ['.local', 'share']

/** The file of a git folder holding the refs git packed: a branch's ref is there when its loose file is not. */
export const PACKED_REFS_FILE = 'packed-refs'

/** How a go-ahead's refusal names its two texts by default (`overlapGoAheadRefusal`). */
export const GO_AHEAD_LABELS = { by: '--by', reason: '--reason' } as const
