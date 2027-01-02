import type { ConfigLookup } from './open-session.types.ts'
import type {
	AcpSessionUpdate,
	AgentCapabilities,
	RunnerRefusal,
	StationAccess,
	VendorProfileId,
} from './runner.types.ts'

/** An MCP server as a layer names it. */
export type McpServerSpec = {
	name: string
	command: string
	args: readonly string[]
	env: Readonly<Record<string, string>>
}

/** An MCP server as the ACP session request carries it (stdio shape, env as name/value pairs). */
export type AcpMcpServer = {
	name: string
	command: string
	args: readonly string[]
	env: readonly { name: string; value: string }[]
}

/** The assembled config (`assembleSessionConfig`), vendor-neutral except the tool strings. */
export type SessionConfig = {
	access: StationAccess
	writeRoots: readonly string[]
	sandbox: 'required' | 'none'
	mcpServers: readonly McpServerSpec[]
	allow: readonly string[]
	deny: readonly string[]
}

/** What goes into the `session/new`, `resume` and `load` requests. */
export type SessionOptions = {
	mcpServers: readonly AcpMcpServer[]
	meta?: Readonly<Record<string, unknown>>
}

export type VendorProfile = {
	id: VendorProfileId
	sandbox: boolean
	/** Whether `configIds` name the options' ids or their ACP categories. */
	configLookup: ConfigLookup
	configIds: { model: string; effort: string; mode: string }
	/** The one mode where every permission reaches the client. */
	askMode: string
	/** Sent when the resolved tier has no effort. */
	defaultEffort: string
	sessionOptions(params: {
		config: SessionConfig
		capabilities: AgentCapabilities
	}): SessionOptions | RunnerRefusal
	servedModelsOf(params: { promptResult: unknown }): readonly string[]
	/** Whether the update is of a skill load, which is never asked for. */
	loadsSkill(params: { update: AcpSessionUpdate }): boolean
	/** Whether the update says its call failed after it ran, as a command with a failing code does. */
	ranAndFailed(params: { update: AcpSessionUpdate }): boolean
}
