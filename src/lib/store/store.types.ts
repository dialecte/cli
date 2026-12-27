import type {
	LotStatusReopened,
	LotStatusStation,
} from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { HandoverRunMarker, StoreEntry } from '../handover/handover.types.ts'
import type { Judge } from '../judge/judge.types.ts'
import type { PrintedText } from '../print/print.types.ts'
import type { KeepDecision } from './keep-decisions.types.ts'
import type { ReopenedLanding } from './reopen-lot.types.ts'
import type { LOT_STATE_NAMES, QUESTION_AUDIENCES } from './store.constants.ts'

/** The states the engine writes in a transition. `input-required` and `committed` are derived, never written. */
export type EngineState = 'working' | 'ready' | 'failed' | 'canceled'

/** The states a lot reports, read from the one list `LOT_STATE_NAMES`. */
export type LotStateName = (typeof LOT_STATE_NAMES)[number]

/** What caused a transition. */
export type TransitionCauseKind =
	| 'start'
	| 'station'
	| 'question'
	| 'answer'
	| 'limit'
	| 'fail'
	| 'overlap'
	| 'stop'
	| 'ready'
	/** A station start with `--reopen` on a landed lot: the lot works again until the next land marks it ready. */
	| 'reopen'
	/** `lot brief`: the brief's public text rewritten; state and position kept. */
	| 'brief'

export type TransitionCause = { kind: TransitionCauseKind; by: string; reason: string }

/** Where the lot stands: step 0 means no station has run. */
export type TransitionPosition = {
	step: number
	of: number
	station: string | null
	round: number | null
}

/** Who a question asks, as `QUESTION_AUDIENCES` lists it. */
export type QuestionAudience = (typeof QUESTION_AUDIENCES)[number]

/** A question as a transition carries it (`id` is `q<k>`). */
export type QuestionRecord = {
	id: string
	audience: QuestionAudience
	station: string
	text: string
	options?: string[]
	details?: string
	ask?: string
}

/** A record of `transitions/<seq>.json`. */
export type Transition = {
	seq: number
	at: string
	lot: string
	state: EngineState
	position: TransitionPosition
	cause: TransitionCause
	question: QuestionRecord | null
	simulated: boolean
	/** A `brief` transition: the sha256 (hex) of the brief it replaced and of the brief it published. */
	brief?: { from: string; to: string }
	/** A `reopen` transition: the landing it supersedes and the review round the reopen is covered by. */
	reopened?: ReopenedLanding
}

/** A transition before it has its number. */
export type TransitionDraft = Omit<Transition, 'seq'>

/** A record of `answers/q<k>.json`. */
export type AnswerRecord = { question: string; answer: string; by: string; at: string }

/** `identity.json`. */
export type LotIdentity = {
	schema: number
	name: string
	index: string
	repository: string
	store: string
	worktree: string | null
	branch: string
	base: { ref: string; commit: string }
	feature: string
	effort: { level: string; source: string }
	simulated: boolean
	scenario: string | null
	/** Simulated lots only: the overlap and branch findings a real start would have been refused for (33S section 5). */
	wouldRefuse?: Refusal[]
	cli: string
	/** The build that started the lot; absent on a lot started before. */
	judge?: Judge
	briefHash: string
	planHash: string
	created: string
}

/** The git folders of the repository a folder is in, found without running git. */
export type StoreLocation = {
	/** The git common folder (real path). */
	common: string
	/** `<common>/dialecte-lots`. */
	store: string
	/** `<common>/dialecte-handover`. */
	registry: string
}

/** Everything `lotState` derives a state from. */
export type LotStateInput = {
	identity: LotIdentity
	transitions: readonly Transition[]
	answers: readonly AnswerRecord[]
	registryEntry: StoreEntry | undefined
	abandonedMarker: { at: string } | undefined
	/** The run marker of a live process (the reader leaves a dead one out). */
	runMarker: HandoverRunMarker | undefined
	/** The change request the lot lands through when it holds a landing and no written hand-over (`lot land`). */
	landing?: { number: number; url: string }
	/** The lot merged (`landed.json`, or the landing state a reader read without writing it): committed. */
	landed?: { tip: string }
}

/** What the lot readers take: the lot folder, its repository's registry, the registry's entries when read already. */
export type LotStateReadParams = {
	lotFolder: string
	/** The repository's hand-over registry (`<git common folder>/dialecte-handover`). */
	registry: string
	/** The registry's entries as a reader of many lots read them once; the registry is read here without them. */
	entries?: readonly StoreEntry[]
}

/**
 * A lot read and its records validated: the input when every record holds, else why the lot is damaged, with its
 * identity when that reads (a simulated one holds no scope); on both, its keep decision when it is kept (KEEP 3.2).
 */
export type CheckedLotState =
	| { input: LotStateInput; keep?: KeepDecision }
	| { damage: string; identity: LotIdentity | undefined; keep?: KeepDecision }

/** An answer file read: the question its file name holds (`q<k>`) and its record. */
export type AnswerFile = { question: string; record: AnswerRecord }

/**
 * A lot read from its records alone, no git: its name, folder, state (`damaged` when its records do not read) and
 * whether it is simulated.
 */
export type LotSummary = {
	name: string
	lotFolder: string
	state: LotStateName | 'damaged'
	simulated: boolean
}

/** What `lotState` derives. */
export type LotStateReport = {
	state: LotStateName
	/** The last transition's `at`; the registry entry's `written` when later and the state comes from the entry. */
	since: string
	/** The last transition's cause is `limit`. */
	limit: boolean
	/** Questions asked and not answered; none on a `canceled`, `failed` or `committed` lot. */
	openQuestions: QuestionRecord[]
	/** The lot is reopened (a reopen no ready mark followed); absent otherwise. */
	reopened?: LotStatusReopened
}

/** The names inside a lot folder that the store itself writes, by what they hold. */
export type StoreFileNames = Readonly<
	Record<
		| 'brief'
		| 'plan'
		| 'scenario'
		| 'identity'
		| 'transitions'
		| 'answers'
		| 'asks'
		| 'events'
		| 'cardsLog'
		| 'registry'
		| 'verify'
		| 'risk'
		| 'scopeChanges'
		| 'review'
		| 'tests'
		| 'tddRuns'
		| 'overlaps'
		| 'planEntry'
		| 'approvals'
		| 'pulledComments'
		| 'forecast'
		| 'design'
		| 'designCopies'
		| 'designReviews'
		| 'baseDeclared'
		| 'carry'
		| 'carryCopies'
		| 'sentBody'
		| 'keep'
		| 'stationSkips'
		| 'accepts'
		| 'revisions'
		| 'retirements',
		string
	>
>

/**
 * An open real lot a scope overlaps: its name, and each pair of entries that meet (`<ours> meets <theirs>`). A
 * damaged lot (P2.2) carries why it is damaged; one whose scope cannot be read holds every path (`met` empty).
 */
export type LotOverlap = {
	name: string
	met: string[]
	/** Why the lot reads damaged; none for a lot whose records hold. */
	damage?: string
	/** A lot whose scope cannot be read: it holds every path. */
	everyPath?: boolean
	/** The met pairs with a lock-file side (decision Q2): never shared, whatever the forecast says. */
	exclusive?: string[]
}

/**
 * What `lot status` reports of the worktree and its `.dialecte/lot` link; null for a simulated lot. `removed`: a closed
 * lot's worktree gone, as a close leaves it (nothing to warn about); `missing`: an open lot's worktree gone.
 */
export type WorktreeCheck = 'present' | 'missing' | 'removed'
export type LinkCheck = 'present' | 'missing' | 'dangling' | 'wrong'

/** The command a lot's state calls for next (null: none), and the further ones. */
export type NextCommands = { next: string | null; also: string[] }

/** The next station of a real lot as `lot status` reads it: the walk's answer and the run of a running station. */
export type StationNext = { next: LotStatusStation; run: string | null }

/** What a record file holds when published: a text, or bytes written as they are (a brief or a plan as read). */
export type RecordContent = string | Uint8Array

/** What a seam of `publishLotFolder` receives: the folder being built. */
export type LotFolderSeam = (temporaryFolder: string) => void

/** What a seam of `publishOnce` and `replaceWhole` receives: the temporary file written, not yet published. */
export type TemporaryFileSeam = (temporaryPath: string) => void

/** What a dead writer's leftovers are: temporary files of a record, or folders of a lot being built. */
export type LeftoverKind = 'files' | 'folders'

/** The hard link `publishOnce` publishes with: `linkSync` by default, a test passes one the file system refuses. */
export type LinkFunction = (existingPath: string, newPath: string) => void

/** The rule tokens a refused brief carries (33S section 5, D9). */
export type RefusalRule =
	| 'shape'
	| 'repository'
	| 'branch-name'
	| 'branch-exists'
	| 'base'
	| 'plan'
	| 'spec-heading'
	| 'scope'
	| 'behaviour'
	| 'lots-outside-scope'
	| 'lots-overlap'
	| 'scope-not-covered'
	| 'overlap'
	| 'public-text'
	| 'wiring'

/** One refusal of a brief: the field it concerns, the rule token, what is wrong (the overlap's lot is named here). */
export type Refusal = { field: string; rule: RefusalRule; detail: string }

/** Whether an id is looked up for a verb that only reads (the cwd store decides) or one that writes (unique across every store). */
export type ResolveMode = 'read' | 'write'

/**
 * What a word of a lot verb names: the lot (its folder's real path), a folder that is no lot (the review-round
 * verbs use it as they always did; `note` says so when a lot of that id also exists), or a refusal (exit 2).
 */
export type LotResolution =
	| { lot: string }
	| { folder: string; note?: string }
	| { exitCode: 2; output: PrintedText }

/** What lists the lot names of a store an id is matched against: the lots whose records hold, or every lot folder. */
export type LotNamesLister = (params: { store: string }) => string[]

/** A refusal of a lot verb, exit 2, as its lines as written (JSON quotes them; the text form prints them). */
export type LotRefusalLines = { exitCode: 2; lines: string[] }

/** `LotResolution` with its refusal as lines. */
export type ResolvedLot = { lot: string } | { folder: string; note?: string } | LotRefusalLines

/** What a verb that needs a lot makes of a word: the lot's folder (real path), or the refusal (exit 2). */
export type LotRequirement = { lot: string } | { exitCode: 2; output: PrintedText }

/** A pause that blocks the thread for `milliseconds` (the overlap check is synchronous; a test records it). */
export type SynchronousPause = (milliseconds: number) => void

/** Where the state folder comes from: the environment (`XDG_STATE_HOME`) and the person's home folder. */
export type StateFolderLocation = {
	environment?: Record<string, string | undefined>
	home?: string
}

/** The state home and where it came from: `$XDG_STATE_HOME` (`variable`) or `<home>/.local/state` (`home`). */
export type StateHome = { path: string; origin: 'variable' | 'home' }

/** What `storeListPath` reads: the state folder's location. */
export type StoreListLocation = StateFolderLocation

/** A lot folder's name and the identity it holds, read once. */
export type LotIdentityEntry = { name: string; identity: LotIdentity }

/** A path of a later commit-list entry that lies inside, or holds, a path of an earlier one (`shared` the inner one). */
export type CommitListOverlap = { earlier: number; later: number; path: string; shared: string }
