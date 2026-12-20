import type { JsonRpcConnection } from './json-rpc.types.ts'
import type { PromptRecord } from './observation.types.ts'
import type { AppliedSettings } from './open-session.types.ts'
import type {
	AgentCapabilities,
	Clock,
	ExitFact,
	OpenSession,
	PinnedAgent,
	PromptOutcome,
	RunBudget,
	RunnerSession,
	StopReport,
} from './runner.types.ts'
import type { AgentInbox } from './session-inbox.types.ts'
import type { SessionLock } from './session-lock.types.ts'
import type { VendorProfile } from './session-options.types.ts'

export type SessionOfParams = {
	agent: PinnedAgent
	protocolVersion: number
	rpc: JsonRpcConnection
	capabilities: AgentCapabilities
	open: OpenSession
	sessionId: string
	applied: AppliedSettings
	lock: SessionLock
	inbox: AgentInbox
	exited: Promise<ExitFact>
	clock: Clock
	/** Samples the agent's process tree (prompt started and ended). */
	sampleTree(): void
	stopAgent(): Promise<StopReport>
}

/** The prompt in flight: whether a cancel was asked, the mode it left, and how a broken stdout ends it. */
export type Turn = {
	cancelRequested: boolean
	escapedMode?: string
	/** The runner cancelled the turn over this budget limit. */
	budgetLimit?: keyof RunBudget
	interrupt(outcome: PromptOutcome): void
	interrupted: Promise<PromptOutcome>
}

/** A prompt waiting for its turn. */
export type QueuedPrompt = {
	text: string
	from: 'runner' | 'outside'
	finish(outcome: PromptOutcome): void
}

/** The prompt side of a session: one prompt at a time, the outcomes kept. */
export type PromptTurns = {
	prompt: RunnerSession['prompt']
	cancel: RunnerSession['cancel']
	/** The agent moved the session to a mode other than the asked one (R4). */
	modeEscaped(params: { mode: string }): void
	/** The agent wrote non-protocol on stdout: the turn in flight ends `protocol-error` (R19). */
	faulted(params: { detail: string }): void
	sentPrompts(): number
	/** The runner stops the turn in flight: its context is over budget (the outcome is `budget`). */
	budgetExceeded(params: { limit: keyof RunBudget }): void
	/** One record per ended prompt, in order. */
	records(): readonly PromptRecord[]
	/** A prompt is in flight. */
	running(): boolean
	/** The clock reading when the last prompt ended; undefined before the first. */
	lastOutcomeAt(): number | undefined
}

/** What the prompt side keeps between turns, behind functions: the records, the counts, the turn in flight. */
export type TurnsState = {
	/** Keeps the record of an ended prompt and answers its outcome. */
	record(record: PromptRecord): PromptOutcome
	records(): readonly PromptRecord[]
	nextPromptId(): string
	countSent(): void
	sentPrompts(): number
	/** The turn in flight, if any. */
	inFlight(): Turn | undefined
	setInFlight(turn: Turn | undefined): void
	/** The mode the agent moved the session to, until it is set back to the asked one. */
	escapedMode(): string | undefined
	setEscapedMode(mode: string | undefined): void
	stampOutcome(at: number): void
	lastOutcomeAt(): number | undefined
}

export type PromptTurnsParams = {
	rpc: JsonRpcConnection
	sessionId: string
	profile: VendorProfile
	/** The id of the session's mode option, as the agent gave it. */
	modeOptionId: string
	exited: Promise<ExitFact>
	clock: Clock
	/** The budget limit a prompt about to be sent is already over (the next prompt is refused unsent), if any. */
	refusedBy(): keyof RunBudget | undefined
	/** Tells the agent to stop the turn, and closes the permissions held for it (R17). */
	sendCancel(): void
	onPromptStarted(params: { promptId: string; from: 'runner' | 'outside' }): void
	onPromptEnded(params: { promptId: string; outcome: PromptOutcome }): void
}
