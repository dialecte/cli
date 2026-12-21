import type { PackageJson } from '../package-json.types.ts'
import type { TddBase } from '../tdd/tdd.types.ts'
import type { GateStep } from './gate-config.types.ts'

/** What a changed-only step runs as in a lot-measured run: its command rebased onto the lot base, or the note saying it is not. */
export type ChangedRun = { run: string } | { note: string }

/** The steps `changedFromRunsOf` reads and the commit its rewritten commands name. */
export type ChangedFromRunsParams = {
	steps: readonly GateStep[]
	packageJson: PackageJson
	/** The lot base the rewritten commands are measured from. */
	commit: string
}

/**
 * How a fast run measures a lot: the lot base, and whether the run is in the lot's own worktree (its tdd ledger is
 * there) or in a review throwaway; or why the lot base cannot be read.
 */
export type FastLotBase = { lotBase: TddBase; own: boolean } | { failure: string }

/** What the lot base of a fast run is read from. */
export type FastLotBaseParams = {
	cwd: string
	packageJson: PackageJson
	/** The gate's own base when it is the lot base (`sharedTddBaseOf`). */
	gateBase: TddBase | undefined
	/** `--base <ref>`. */
	ref: string | undefined
}

/** What a run reads of how it measures a lot (`fastLotBaseOf`, `changedFromRunsOf`): absent in a run that does not. */
export type FastLotMeasure = {
	lot?: FastLotBase
	/** Set when the lot base was read: the changed-only steps of the run, rebased or marked as not. */
	changedRuns?: ReadonlyMap<GateStep, ChangedRun>
}
