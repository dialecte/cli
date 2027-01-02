import type { GateMode } from '../gate/gate.types.ts'
import type { GateRunKeeper } from './gate-run-keeper.types.ts'
import type { GateRunKind } from './gate-runs.types.ts'

/** The kind of entry each gate mode opens and clears: a release run counts as a full one. */
export const GATE_RUN_KINDS: Readonly<Record<GateMode, GateRunKind>> = {
	fast: 'fast',
	full: 'full',
	release: 'full',
}

/** The keeper of a run outside a lot's own worktree: nothing is written. */
export const IDLE_GATE_RUN_KEEPER: GateRunKeeper = {
	noteFailed: () => undefined,
	moveTo: () => undefined,
	endUnder: () => undefined,
}
