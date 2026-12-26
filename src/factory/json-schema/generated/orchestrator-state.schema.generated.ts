// Generated from orchestrator-state.schema.json by npm run schema:generate. Do not edit.

/** Dialecte orchestrator state */
export type OrchestratorState = {
	schema: 1
	workspace: OrchestratorStateWorkspace
	updatedAt: string
	lanes: readonly OrchestratorStateLane[]
	lots: readonly OrchestratorStateLot[]
	runs: readonly OrchestratorStateRun[]
	runners: readonly OrchestratorStateRunner[]
	held: readonly OrchestratorStateHeld[]
	waitingOnYou: readonly OrchestratorStateWaiting[]
	prs: readonly OrchestratorStateChangeRequest[]
	next: readonly OrchestratorStateNext[]
	seen: readonly OrchestratorStateSeen[]
}

export type OrchestratorStateChangeRequest = {
	repo: string
	head: string
	ci: string
	review: string
}

export type OrchestratorStateHeld = {
	item: string
	by: 'user' | 'runner' | 'overlap'
	since: string
	until?: string
}

export type OrchestratorStateLane = {
	name: string
	repos: readonly string[]
	holds: readonly string[]
	owns: readonly string[]
	mode: 'running' | 'hold' | 'paused'
	plan: string
	queue: readonly string[]
	pin?: string
	sessions?: readonly OrchestratorStateSession[]
}

export type OrchestratorStateLot = {
	id: string
	lane: string
	repo: string
	state: 'working' | 'ready' | 'failed' | 'canceled' | 'input-required' | 'committed'
	station: string
	attempt: number
	pr: string
	head: string
	run?: OrchestratorStateLotRun
}

export type OrchestratorStateLotRun = {
	runner: string
	handle: string
}

export type OrchestratorStateNext = {
	lane: string
	lot: string
}

export type OrchestratorStateRun = {
	id: string
	kind: string
	subject: string
	runner: string
	attempt: number
	status: string
	started: string
	until?: string
}

export type OrchestratorStateRunner = {
	id: string
	available: boolean
	until?: string
	tokensSinceReset: number
	usage?: string
}

export type OrchestratorStateSeen = {
	source: string
	event: string
}

export type OrchestratorStateSession = {
	id: string
	since: string
}

export type OrchestratorStateWaiting = {
	id: string
	kind: 'gate' | 'question'
	text: string
	line?: string
	options?: readonly string[]
}

export type OrchestratorStateWorkspace = {
	root: string
	key: string
}
