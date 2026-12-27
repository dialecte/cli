import type { RunnerSession } from '../runner.types.ts'
import type { StationRunResult } from './station-run.types.ts'

/** The words an end is written with, and the names of the reported facts left out of them. */
export type KeptEndWords = { words: readonly string[]; leftOut: readonly string[] }

/** Words of an end taken together: one word, or a fact's flag with its values. */
export type EndWordGroup = { words: readonly string[]; fact?: string }

/** The one end of a run's start: written once, by whichever of the interrupt hook and the run's own end comes first. */
export type RunEnding = {
	/** The start is recorded: its run id, and the session whose facts the end carries; a print run has none. */
	begin(params: { run: string; session?: RunnerSession }): void
	/** The relay listens: `outside` answers what its readers have sent so far, for the end the interrupt hook writes. */
	heard(params: { outside: () => StationRunResult['outside'] }): void
	/** The interrupt hook ran: the run is to stop, and its end is written now when the start is recorded. */
	fire(): void
	/** Whether the interrupt hook ran. */
	fired(): boolean
	/** Writes the end of a recorded start as stopped by interrupt; nothing before the start or after an end. */
	endStopped(): StationRunResult | undefined
	/** Writes the end with `result`; nothing before the start or after an end. */
	end(params: { result: StationRunResult }): void
	/** The time since `begin`, in whole milliseconds; 0 before it. */
	elapsedMs(): number
	/** Says a refused end through `deps.out`, for a path whose report may never be read. */
	sayRefusal(): void
	/** The lines of an end the lot refused and not said yet, if one was: what the report carries. */
	refusal(): readonly string[] | undefined
}
