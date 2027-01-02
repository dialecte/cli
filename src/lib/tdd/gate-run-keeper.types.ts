import type { GateRecord } from '../gate-records/gate-records.types.ts'
import type { GateRecordPlace, HeldGateSequence } from '../gate-records/gate-sequence.types.ts'
import type { GateMode, StepResult } from '../gate/gate.types.ts'

/** The run to keep: where its records go, the folder it runs in and its mode. */
export type GateRunKeeperParams = { record: GateRecordPlace; cwd: string; mode: GateMode }

/** What a gate run tells its lot's tests record while it runs. */
export type GateRunKeeper = {
	/** Writes the first failed step of `results` down at once; a write that fails leaves the start standing. */
	noteFailed: (results: readonly StepResult[]) => void
	/**
	 * The tree the steps read (git tree id), when there is one: a start on another tree moves to it. Why it could not
	 * be moved, or undefined.
	 */
	moveTo: (tree: string | undefined) => string | undefined
	/** Under the hold that wrote the run's record: what the run answers. The `!` line when it could not be written. */
	endUnder: (params: { held: HeldGateSequence; record: GateRecord }) => string | undefined
}
