import type { ModelTierMap, VendorHost, VendorId } from '../../../lib/models/model-tiers.types.ts'
import type { Prime } from '../../json-schema/generated/prime.schema.generated.ts'
import type { PrintAgent, PrintObservation } from '../fallback/print-agent.types.ts'
import type { OutsideInput } from '../relay/relay.types.ts'
import type { RunnerAttestation } from '../runner-attestation.types.ts'
import type {
	Clock,
	OpenSession,
	PinnedAgent,
	PromptOutcome,
	RunBudget,
	RunObservation,
	StateFolderLocation,
} from '../runner.types.ts'
import type { RUNNABLE_STATIONS, STATION_RUN_REFUSALS } from './station-run.constants.ts'

/** A walk station that also has an envelope row of the same name. */
export type RunnableStation = (typeof RUNNABLE_STATIONS)[number]

export type StationVerdicts = { words: readonly string[]; required: boolean }

export type StationRunRefusalId = keyof typeof STATION_RUN_REFUSALS

/** A refusal of a station run is data: an id and its filled line; `printRoute` when the print form can answer it. */
export type StationRunRefusal = { refusal: StationRunRefusalId; line: string; printRoute?: true }

/** What the factory may not import: handed in by `defaultRunnerDeps`, or a fixture in the tests. */
export type RunnerVocabulary = {
	tiers: ModelTierMap
	hosts: readonly VendorHost[]
	modelAlias(name: string): string | undefined
	judges(station: string): boolean
	wordLimit: number
	moneyDecimals: number
	decimalPattern: RegExp
	tokenTotal(parts: RunObservation['tokens']): number
	escape(text: string): string
	/** The section of the running cli's stations page for a station: its lines, or undefined. */
	definitionOf(station: string): readonly string[] | undefined
	/** That page's absolute path, for the refusal line. */
	definitionPage: string
}

export type StationPlan = {
	lot: string
	station: RunnableStation
	step: number | null
	round: number | null
	attempt: number | null
	/** `Prime.worktree`, absolute: the agent's working folder. */
	worktree: string
	/** The folder of the lot's brief: read by the station, never written. */
	lotFolder: string
	open: OpenSession
	prompt: string
	/** The prompt of the same station in the print form. */
	printPrompt: string
	verdicts: StationVerdicts
	judges: boolean
	/** The `hosts` entry whose `agent` is the row's profile id, when it serves one vendor. */
	vendor?: VendorId
}

export type StationRunOutcome =
	| PromptOutcome
	| { kind: 'stalled'; silentMs: number }
	| { kind: 'stopped'; by: 'outside' | 'interrupt' }
	| { kind: 'no-verdict' }
	| { kind: 'outside-verdict' }
	| { kind: 'unasked-call'; callKind: string }
	| { kind: 'relay-failed'; detail: string }
	| { kind: 'print-failed'; detail: string }

/** Whose turn gave the verdict: the station's own prompt, or a prompt a person sent. */
export type VerdictOrigin = NonNullable<RunnerAttestation['verdictFrom']>

/** What a run's prompts settle to: the outcome, and the verdict word with whose turn gave it. */
export type StationOutcomeReading = {
	outcome: StationRunOutcome
	verdict?: string
	verdictFrom?: VerdictOrigin
}

export type StationRunResult = {
	via: 'acp' | 'print'
	outcome: StationRunOutcome
	verdict?: string
	verdictFrom?: VerdictOrigin
	/** The `--exit` code of the station's end. */
	exit: number
	observation: RunObservation | PrintObservation
	outside: { prompts: number; answers: number; cancels: number }
	partial: boolean
}

/** One station call's answer, read by `src/commands` from `lotStation`'s `--json`. */
export type StationCallAnswer = { exitCode: number; run?: string; lines: readonly string[] }

export type RunBounds = { stallMs: number; budget: RunBudget }

/** The part of the child-process primitive the print run uses. */
export type RunChild = (params: {
	command: string
	args: string[]
	cwd: string
	input?: string
	environment?: Record<string, string>
	onProcessGroup?: (pid: number) => void
	clock?: Clock
	watchdog?: { stallAfter?: number }
}) => Promise<{ exitCode: number | undefined; output: string; stalled?: { report: string } }>

/** Every value a run needs from outside the factory, each set by `defaultRunnerDeps`. */
export type RunnerDeps = {
	prime(params: { lot: string; cwd: string }): Prime | StationRunRefusal
	station(params: {
		cwd: string
		words: readonly string[]
		runner?: RunnerAttestation
	}): StationCallAnswer
	vocabulary: RunnerVocabulary
	/** The tier map of the person's settings at the lot's `worktree` (the release's when no folder is there), or the refusal of those settings. */
	tiersAt(params: { worktree: string }): ModelTierMap | StationRunRefusal
	/** The hooks folder git runs the worktree's hooks from; undefined only when the worktree's folder does not exist. */
	hooksFolderAt(params: { worktree: string }): string | undefined | StationRunRefusal
	/** What git and npm load in the worktree, by printable name and digest, or the refusal of that reading; never throws. */
	fingerprintAt(params: { worktree: string }): ReadonlyMap<string, string> | StationRunRefusal
	/** The faults the station verb finds in the words after `lot station`, by its own field rules; none when fine. */
	stationFaults(params: { cwd: string; words: readonly string[] }): readonly string[]
	findExecutable(params: { word: string }): string | undefined
	runChild: RunChild
	rows: { acp: readonly PinnedAgent[]; print: readonly PrintAgent[] }
	clock: Clock
	stateHome: StateFolderLocation
	platform: NodeJS.Platform
	uid?: number
	bounds: RunBounds
	onInterrupt(hook: () => void): () => void
	interrupted(): boolean
	onOutside?(input: OutsideInput): void
	out(line: string): void
}

/** A run whose start is recorded and whose relay listens: what the started line names. */
export type StationStarted = { plan: StationPlan; run: string; observation: RunObservation }

export type StationRunRequest = {
	lot: string
	cwd: string
	fallback?: 'none' | 'print'
	/** Called once, after the start is recorded and the relay listens, before the first turn. */
	onStarted(started: StationStarted): void
	/** Called once before a print run starts, with the refusal line that led to it; a print run never calls `onStarted`. */
	onFallback?(fallback: { line: string; agentId: string }): void
	deps: RunnerDeps
}

export type StationRunReport = {
	plan: StationPlan
	run: string
	sessionId: string | null
	result: StationRunResult
	/** The lines of the end the lot refused, when it did: the run is kept. */
	endRefused?: readonly string[]
}
