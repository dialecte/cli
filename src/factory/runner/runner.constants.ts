import type { ConfigLookup } from './open-session.types.ts'

/** The vendor profiles a pinned row can name. */
export const VENDOR_PROFILE_IDS = ['claude-code', 'acp-generic'] as const

/** What a station may require of an agent (`OpenSession.requires`). */
export const STATION_REQUIREMENTS = ['resume', 'load', 'close', 'mcp-http', 'sandbox'] as const

/** The capability names a pinned row may expect, and `AgentCapabilities` holds. */
export const AGENT_CAPABILITY_NAMES = [
	'load',
	'resume',
	'close',
	'list',
	'mcpHttp',
	'mcpSse',
	'sandbox',
] as const

/** The refusal ids and their lines; `{detail}` is filled with what the refusal names. */
export const RUNNER_REFUSALS = {
	'unknown-key': 'the layer or row holds a key it does not know: {detail}',
	'row-invalid': 'the row is missing a key or holds one of the wrong type or value: {detail}',
	'schema-unknown': 'the row names a schema version this runner does not read: {detail}',
	'unknown-profile': 'the row names a profile that does not exist: {detail}',
	'layer-conflict': 'two layers name the same MCP server: {detail}',
	'tool-pattern-in-allow': 'allow holds tool names only, a pattern goes in deny: {detail}',
	'profile-cannot-carry': 'this profile cannot carry the config, it is never dropped: {detail}',
	'requirement-missing': 'the agent does not offer what the station requires: {detail}',
	'protocol-mismatch': 'the agent answered another protocol version: {detail}',
	'agent-version-mismatch': 'the agent is not the pinned adapter version: {detail}',
	'agent-drifted': 'the agent lacks a capability its row expects: {detail}',
	'agent-exited': 'the agent exited before it answered initialize: {detail}',
	'sign-in-needed': 'the agent asks for its own sign-in: {detail}',
	'config-not-applied': 'the agent did not apply a session setting: {detail}',
	'effort-not-offered': 'the model offers no effort option: {detail}',
	'model-not-offered': 'the agent does not offer the resolved model: {detail}',
	'session-refused': 'the agent refused the session: {detail}',
	'agent-stopped': 'the agent was stopped, no session opens on it: {detail}',
	'session-owned': 'another runner owns this session: {detail}',
	'session-id-unsafe': 'the session id cannot be written in a lock: {detail}',
	'lock-unreadable': 'the session lock is not one this runner reads: {detail}',
} as const

export const CLOSE_WAIT_MILLISECONDS = 5_000

/** The stop reasons of a `session/prompt` result that end a turn as `ended`; `cancelled` is its own outcome. */
export const ENDED_STOP_REASONS = [
	'end_turn',
	'max_tokens',
	'max_turn_requests',
	'refusal',
] as const
export const CANCELLED_STOP_REASON = 'cancelled'

/** The permission option kinds the runner picks from; the `*_always` kinds are never picked (R16). */
export const PERMISSION_OPTION_KINDS = {
	allowOnce: 'allow_once',
	rejectOnce: 'reject_once',
} as const

/** The message of the `-32601` answer to an agent request the client does not serve (R14). */
export const UNSERVED_REQUEST_MESSAGE = 'not served by this client'

export const JSON_RPC_RATE_LIMITED = -32003
export const JSON_RPC_METHOD_NOT_FOUND = -32601
export const JSON_RPC_AUTH_REQUIRED = -32000

export const SESSION_LOCK_FIRST_LINE = 'runner-session-lock'
export const SESSION_LOCK_VERSION = '1'

/** The keys of a pinned-agent row (`pinned-agent.schema.json`). */
export const PINNED_AGENT_KEYS = [
	'schema',
	'id',
	'command',
	'args',
	'env',
	'adapterVersion',
	'protocolVersion',
	'profile',
	'expects',
] as const

/** The one row schema version this runner reads. */
export const PINNED_AGENT_SCHEMA_VERSION = 1

/** The `session/update` kinds the runner reads besides relaying them. */
export const SESSION_UPDATE_KINDS = {
	currentMode: 'current_mode_update',
	configOption: 'config_option_update',
} as const

/** How an option is looked up on a profile, as a phrase of a refusal detail. */
export const CONFIG_LOOKUP_WORDS = {
	id: 'with id',
	category: 'of category',
} as const satisfies Record<ConfigLookup, string>
