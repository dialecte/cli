import type { RunObservation, RunnerSession } from '../runner/runner.types.ts'
import type { JudgementEnd } from './judgement.types.ts'

/** The two records of one run: each written at most once, synchronously, and never throwing. */
export type JudgementEnding = {
	/** The session is open: keeps the start, and answers why it could not. */
	open(params: { session: RunnerSession }): readonly string[] | undefined
	/** Keeps the end; nothing before `open` or after an end. */
	end(params: { end: JudgementEnd; observation: RunObservation }): void
	/** The interrupt hook: keeps the end as stopped by interrupt, on the same terms. */
	fire(): void
	/** Why the end was not kept, if it was not. */
	notRecorded(): readonly string[] | undefined
}
