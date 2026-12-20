import type { AgentConnection, Clock, PinnedAgent, StateFolderLocation } from './runner.types.ts'

export type StartAgentParams = {
	agent: PinnedAgent
	cwd: string
	clock?: Clock
	stateHome?: StateFolderLocation
	/** Every start-time read (tree samples and stop) goes through it. Default `processStartTime`. */
	startTimeOf?: (pid: number) => string | undefined
}

/** What `initialize` answered once the pins hold; `signIn` names the agent's own sign-in methods. */
export type Initialized = {
	capabilities: AgentConnection['capabilities']
	agentInfo: AgentConnection['agentInfo']
	signIn: string
}
