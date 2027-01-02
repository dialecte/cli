import type { ModelTierName } from '../../lib/models/model-tiers.types.ts'
import type { JudgementAnswer } from '../json-schema/generated/judgement-answer.schema.generated.ts'
import type {
	AgentConnection,
	PinnedAgent,
	ResolvedTier,
	RunObservation,
	RunnerSession,
} from '../runner/runner.types.ts'
import type { RunnerDeps, StationRunOutcome } from '../runner/station/station-run.types.ts'
import type { KeepRunParams, KeepRunResult } from './judgement-run-record.types.ts'
import type { JUDGEMENT_KIND_KEYS } from './judgement.constants.ts'

export type { JudgementAnswer }

/** A key of a kind's front matter. */
export type JudgementKindKey = (typeof JUDGEMENT_KIND_KEYS)[number]

/** The side of the orchestration share a kind's runs count for. */
export type RunSide = 'orchestration' | 'lot'

/** A judgement kind as read from its file: `hash` is the sha256 of the file's bytes. */
export type JudgementKind = {
	name: string
	description: string
	tier: ModelTierName
	side: RunSide
	prompt: string
	hash: string
}

/** The judged file: its text and hash from one read. */
export type JudgementSubject = { name: string; hash: string; text: string }

/** One claim of an answer. */
export type JudgementClaim = JudgementAnswer['claims'][number]

/** What the agent says about one claim. */
export type ClaimResult = JudgementClaim['result']

/** An agent's message read as an answer, or why it is none. */
export type JudgementAnswerRead = { answer: JudgementAnswer } | { faults: readonly string[] }

/** A claim with what the engine takes it for. */
export type SettledClaim = JudgementClaim & { settled: ClaimResult | 'unproven' }

/** The code read: the work tree, its head, and whether it has local changes. */
export type JudgementTree = { root: string; head: string; changed: boolean }

export type JudgementEnd =
	| { state: 'answered'; claims: readonly SettledClaim[] }
	| { state: 'invalid-answer'; faults: readonly string[] }
	| { state: 'failed'; outcome: StationRunOutcome }

export type JudgementReport = {
	kind: JudgementKind
	subject: JudgementSubject
	tree: JudgementTree
	end: JudgementEnd
	/** The faults of the first answer, when it was sent back. */
	refused?: readonly string[]
	/** How many reads and searches of the agent the rule refused. */
	refusedLooks: number
	observation: RunObservation
	/** Why the end of the run was not recorded, when it was not. */
	notRecorded?: readonly string[]
}

export type JudgementDeps = Pick<
	RunnerDeps,
	| 'vocabulary'
	| 'tiersAt'
	| 'findExecutable'
	| 'rows'
	| 'clock'
	| 'stateHome'
	| 'bounds'
	| 'onInterrupt'
	| 'interrupted'
> & {
	/** The bytes of a shipped kind file, or undefined; and the names there are. */
	kindFile(params: { name: string }): Buffer | undefined
	kindNames(): readonly string[]
	subjectOf(params: { file: string }): JudgementSubject | { why: string }
	/** Undefined outside every work tree. */
	treeOf(params: { cwd: string }): JudgementTree | undefined
	/** Keeps one record of a run. */
	keepRun(params: KeepRunParams): KeepRunResult
}

/** What is told once the session is open, before the first prompt. */
export type JudgementStarted = {
	kind: JudgementKind
	observation: RunObservation
	/** Why the start of the run was not recorded, when it was not. */
	notRecorded?: readonly string[]
}

/** What a judgement runs on, all of it settled before any agent starts. */
export type JudgementPlan = {
	kind: JudgementKind
	subject: JudgementSubject
	tree: JudgementTree
	row: PinnedAgent
	resolved: ResolvedTier
}

/** The open session of a judgement and what its prompts are run with. */
export type JudgementConversation = {
	plan: JudgementPlan
	deps: JudgementDeps
	connection: AgentConnection
	session: RunnerSession
	/** How many reads and searches the rule refused so far. */
	refusedLooks(): number
	isInterrupted(): boolean
}

/** What one prompt gave: the agent's message and whether it lost text, or the end of a run that failed on it. */
export type JudgementTurn =
	| { text: string; cut: boolean }
	| { failed: Extract<JudgementEnd, { state: 'failed' }> }

/** How the conversation ended, with the faults of a first answer that was sent back. */
export type JudgementExchange = Pick<JudgementReport, 'end' | 'refused'>
