/** The record kinds the cli ships, each version by its schema file. */
import handoffSchema from './handoff-1.schema.json' with { type: 'json' }
import judgementRunSchema from './judgement-run-1.schema.json' with { type: 'json' }

import type { KindRegistry } from '../records.types.ts'

/** The kind of the hand-off a station's end leaves. */
export const HANDOFF_KIND = 'handoff'

/** The kind of the record a judgement run leaves, kept in the repository alone. */
export const JUDGEMENT_RUN_KIND = 'judgement-run'

export const RECORD_KINDS: KindRegistry = {
	[HANDOFF_KIND]: { 1: handoffSchema },
	[JUDGEMENT_RUN_KIND]: { 1: judgementRunSchema },
}
