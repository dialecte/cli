import type { TddTargets } from './tdd.types.ts'

/** The gate's reason segment for the reds tdd green refuses: a red case with no verdict in the change. */
export const ORPHANED_REDS_REASON =
	'{count} red case(s) with no verdict in the change (tdd green refuses them)'

/** Every case of the change targeted: the gate and status read the books over all of it (`cases: []` targets every case). */
export const EVERY_CASE_TARGETED: TddTargets = { cases: [], files: [], named: [] }
