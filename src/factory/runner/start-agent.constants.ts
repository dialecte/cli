/**
 * How long a stop lets the agent leave by itself after its stdin ended, and how long a closed `initialize` waits for
 * the agent's exit, before the tree is signalled.
 */
export const END_WAIT_MILLISECONDS = 1_000

/** How long the exit of an agent waits for its stderr to drain once the child has exited. */
export const STDERR_DRAIN_MILLISECONDS = 500

/** How much of the agent's stderr the exit fact keeps. */
export const STDERR_TAIL_CHARACTERS = 4_000

/** The ACP methods the client sends. */
export const ACP_METHODS = {
	initialize: 'initialize',
	sessionNew: 'session/new',
	sessionResume: 'session/resume',
	sessionLoad: 'session/load',
	sessionClose: 'session/close',
	setConfigOption: 'session/set_config_option',
	sessionPrompt: 'session/prompt',
	sessionCancel: 'session/cancel',
} as const

/** The methods the agent sends the client. */
export const ACP_CLIENT_METHODS = {
	sessionUpdate: 'session/update',
	requestPermission: 'session/request_permission',
} as const

/** The request that opens a session, by how it is opened. */
export const SESSION_REQUEST_METHODS = {
	new: ACP_METHODS.sessionNew,
	resume: ACP_METHODS.sessionResume,
	load: ACP_METHODS.sessionLoad,
} as const
