// Generated from orchestrate-gather.schema.json by npm run schema:generate. Do not edit.

/**
 * Dialecte orchestrator gather
 *
 * The versioned document of `orchestrate gather --json`: one repository's open change requests with their checks and queue state. A moment's view, not a snapshot: one merged or closed between the list and its own reads is still listed; its `queued` may be either value, so it does not tell whether the change request is still open.
 */
export type OrchestrateGather = {
	schema: OrchestrateGatherVersion
	/** The real path of the folder read: a subfolder of a repository is accepted and held as that subfolder, neither the repository's top level nor the host's name of it. */
	repository: string
	/** By number, oldest first. */
	changeRequests: readonly OrchestrateGatherChangeRequest[]
}

/** One open change request. */
export type OrchestrateGatherChangeRequest = {
	number: number
	url: string
	title: string
	draft: boolean
	/** Its head branch's bare name. */
	branch: string
	/** The branch it merges into. */
	base: string
	/** The commit its checks ran on. */
	head: string
	/** True while the host merges it once its checks pass. */
	queued: boolean
	checks: OrchestrateGatherChecks
}

/** One check: how it ended, its run and its page when the host names them. */
export type OrchestrateGatherCheck = {
	name: string
	outcome: 'passed' | 'failing' | 'pending'
	run?: string
	url?: string
}

/** The checks on its head. */
export type OrchestrateGatherChecks = {
	head: string
	state: 'green' | 'failing' | 'pending' | 'none'
	failing: readonly string[]
	pending: readonly string[]
	checks: readonly OrchestrateGatherCheck[]
}

/** The gather document's schema version. */
export type OrchestrateGatherVersion = 1
