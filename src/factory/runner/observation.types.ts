import type { ExitFact, PromptOutcome, RunBudget, RunObservation } from './runner.types.ts'
import type { VendorProfile } from './session-options.types.ts'

/** What the session asked and applied, as the observation states it. */
export type ObservationIdentity = Pick<
	RunObservation,
	| 'askedTier'
	| 'agentPin'
	| 'protocolVersion'
	| 'sessionId'
	| 'how'
	| 'setModel'
	| 'setEffort'
	| 'mode'
>

/** One prompt's end: its outcome, and the `session/prompt` result when the agent answered with one. */
export type PromptRecord = { outcome: PromptOutcome; result?: unknown }

/** A `usage_update` the agent sent: the context used and its size, and the cost so far when it carried one. */
export type UsageUpdateFact = {
	used: number
	size: number
	cost?: { amount: number; currency: string }
}

export type ObservationParams = {
	identity: ObservationIdentity
	profile: Pick<VendorProfile, 'servedModelsOf'>
	/** The prompts sent to the agent. */
	prompts: number
	/** One record per ended prompt, in order. */
	records: readonly PromptRecord[]
	/** Every `usage_update` of the session, in arrival order. */
	updates: readonly UsageUpdateFact[]
	/** A prompt is in flight. */
	running: boolean
	exit?: ExitFact
	durationMs: number
}

export type BudgetVerdictParams = {
	budget: RunBudget
	/** The context of the current `usage_update`: `maxContextTokens` bounds one turn, not the session's peak. */
	context?: { used: number }
	totalTokens: number
}
