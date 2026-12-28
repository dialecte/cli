import type { ModelTierName } from '../../lib/models/model-tiers.types.ts'
import type { Clock } from '../../lib/progress/clock.types.ts'
import type { StationAccess } from '../../lib/stations/station-agents.types.ts'
import type { StateFolderLocation } from '../../lib/store/store.types.ts'
import type {
	AGENT_CAPABILITY_NAMES,
	RUNNER_REFUSALS,
	STATION_REQUIREMENTS,
	VENDOR_PROFILE_IDS,
} from './runner.constants.ts'
import type { SessionConfig } from './session-options.types.ts'

export type { Clock, StateFolderLocation, StationAccess }

export type VendorProfileId = (typeof VENDOR_PROFILE_IDS)[number]
export type StationRequirement = (typeof STATION_REQUIREMENTS)[number]
export type AgentCapabilityName = (typeof AGENT_CAPABILITY_NAMES)[number]
export type RunnerRefusalId = keyof typeof RUNNER_REFUSALS

/** A refusal is data: an id from `RUNNER_REFUSALS` and its filled line. */
export type RunnerRefusal = { refusal: RunnerRefusalId; line: string }

/** A station asks a tier; the caller resolves it; the seam consumes it. */
export type ResolvedTier = { tier: ModelTierName; model: string; effort?: string }

export type RunBudget = { maxContextTokens: number; maxTotalTokens: number }

/** From `initialize.agentCapabilities`; `sandbox` from the profile. */
export type AgentCapabilities = {
	load: boolean
	resume: boolean
	close: boolean
	list: boolean
	mcpHttp: boolean
	mcpSse: boolean
	sandbox: boolean
}

/** A pinned-agent row (`pinned-agent.schema.json`). */
export type PinnedAgent = {
	schema: 1
	id: string
	command: string
	args: readonly string[]
	env: Readonly<Record<string, string>>
	adapterVersion: string
	protocolVersion: number
	profile: VendorProfileId
	expects: readonly AgentCapabilityName[]
}

export type AcpSessionUpdate = { sessionUpdate: string } & Readonly<Record<string, unknown>>

export type PermissionOptions = readonly { optionId: string; name: string; kind: string }[]

export type PermissionRequest = {
	sessionId: string
	toolCall: Readonly<Record<string, unknown>>
	options: PermissionOptions
}

/** What the client answers `session/request_permission` with: a chosen option, or `cancelled` (the fail-closed answer). */
export type PermissionOutcome = { outcome: 'selected'; optionId: string } | { outcome: 'cancelled' }

/** What a permission rule answers, with why when it says so. */
export type PermissionDecision = { decision: 'allow' | 'reject' | 'ask'; because?: string }

export type PermissionRule = (params: { request: PermissionRequest }) => PermissionDecision

export type ExitFact = { code: number | null; signal: string | null; stderrTail: string }

export type PendingPermission = { requestId: string; request: PermissionRequest }
export type AnswerResult = { kind: 'answered' } | { kind: 'not-pending' }
export type CloseReport = { closed: boolean }
export type StopReport = { left: readonly { pid: number; command: string }[] }

export type RunObservation = {
	askedTier: ModelTierName
	agentPin: string
	protocolVersion: number
	sessionId: string
	how: 'new' | 'resume' | 'load'
	setModel?: string
	setEffort?: string
	mode?: string
	servedModels: readonly string[]
	/** Each part summed over the turns that reported it; absent when none did. */
	tokens: Partial<Record<'input' | 'output' | 'cacheRead' | 'cacheWrite' | 'total', number>>
	peakContext?: { used: number; size: number }
	cost?: { amount: number; currency: string }
	prompts: number
	outcomes: readonly PromptOutcome[]
	exit?: ExitFact
	durationMs: number
	partial: boolean
}

export type RunnerEvent =
	| { kind: 'update'; update: AcpSessionUpdate }
	| { kind: 'notice'; method: string; params: unknown }
	| { kind: 'permission-asked'; requestId: string; request: PermissionRequest; because?: string }
	| {
			kind: 'permission-answered'
			requestId: string
			decision: 'allow' | 'reject' | 'cancelled'
			by: 'rule' | 'outside' | 'runner'
			because?: string
			/** The call, when the rule answered. */
			toolCallId?: string
	  }
	| { kind: 'prompt-started'; promptId: string; from: 'runner' | 'outside' }
	| { kind: 'prompt-ended'; promptId: string; outcome: PromptOutcome }
	| { kind: 'unsupported-request'; method: string }
	| { kind: 'reader-dropped'; reason: string }
	| { kind: 'exit'; exit: ExitFact }

export type PromptOutcome =
	| { kind: 'ended'; stopReason: 'end_turn' | 'max_tokens' | 'max_turn_requests' | 'refusal' }
	| { kind: 'cancelled' }
	| { kind: 'budget'; stoppedBy: 'runner'; limit: keyof RunBudget }
	| { kind: 'rate-limited'; resetsAt?: string; pool?: string }
	| { kind: 'sign-in-needed' }
	| { kind: 'agent-error'; code: number; message: string; errorKind?: string }
	| { kind: 'mode-escaped'; mode: string }
	| { kind: 'exited'; exit: ExitFact }
	| { kind: 'protocol-error'; detail: string }

/** The chat seam: the runner owns the session; readers subscribe; outside writers call these. */
export type RunnerSession = {
	sessionId: string
	how: 'new' | 'resume' | 'load'
	prompt(params: { text: string; from: 'runner' | 'outside' }): Promise<PromptOutcome>
	cancel(): Promise<void>
	answerPermission(params: { requestId: string; decision: 'allow' | 'reject' }): AnswerResult
	pendingPermissions(): readonly PendingPermission[]
	subscribe(params: { listener: (event: RunnerEvent) => void }): () => void
	observation(): RunObservation
	close(): Promise<CloseReport>
}

export type OpenSession = ({ how: 'new' } | { how: 'resume' | 'load'; sessionId: string }) & {
	config: SessionConfig
	resolved: ResolvedTier
	requires: readonly StationRequirement[]
	budget: RunBudget
	permissionRule: PermissionRule
}

export type AgentConnection = {
	agent: PinnedAgent
	capabilities: AgentCapabilities
	agentInfo: { name: string; version: string }
	openSession(params: OpenSession): Promise<RunnerSession | RunnerRefusal>
	stop(): Promise<StopReport>
	exited: Promise<ExitFact>
}
