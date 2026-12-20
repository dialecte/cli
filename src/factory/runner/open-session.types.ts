import type { JsonRpcConnection } from './json-rpc.types.ts'
import type {
	AgentCapabilities,
	Clock,
	ExitFact,
	PinnedAgent,
	StateFolderLocation,
	StopReport,
} from './runner.types.ts'
import type { AgentInbox } from './session-inbox.types.ts'

/** What a connection hands `openSessionOf` besides the request: the started agent and where its locks live. */
export type OpenSessionContext = {
	agent: PinnedAgent
	cwd: string
	rpc: JsonRpcConnection
	capabilities: AgentCapabilities
	/** The agent's own sign-in methods by name, as `initialize` advertised them. */
	signIn: string
	stateHome?: StateFolderLocation
	/** Where the agent's notifications, requests and framing faults reach the session once handed out. */
	inbox: AgentInbox
	exited: Promise<ExitFact>
	clock: Clock
	/** Samples the agent's process tree: the runner does it at each prompt started and ended. */
	sampleTree(): void
	/** Brings the agent down (the connection's `stop`). */
	stopAgent(): Promise<StopReport>
}

/** A select option of the session's `configOptions`: its id, its current value and the values it offers. */
export type ConfigOption = {
	id: string
	/** The ACP category the agent gives the option, when it gives one. */
	category?: string
	currentValue: string
	values: readonly string[]
}

/** What a profile's config ids name: the option's own id, or its ACP category. */
export type ConfigLookup = 'id' | 'category'

/** The settings re-sent and read back as applied before the session is handed out. */
export type AppliedSettings = {
	model: string
	effort?: string
	mode: string
	/** The id the agent gave its mode option: what a reset of the mode is sent on. */
	modeOptionId: string
}
