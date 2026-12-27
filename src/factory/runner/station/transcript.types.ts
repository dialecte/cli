import type { StationRunOutcome } from './station-run.types.ts'

/** One ended prompt of a run: how it ended, what the agent said in it, and whose prompt it was. */
export type EndedPrompt = {
	outcome: StationRunOutcome
	text: string
	from: 'runner' | 'outside'
	/** Set when the message was longer than what is kept: `text` is its end. */
	cut?: true
}

/** What the readers of a session saw of its prompts. */
export type Transcript = {
	/** The prompts that ended, in order. */
	prompts(): readonly EndedPrompt[]
	/** Stops reading. */
	stop(): void
}
