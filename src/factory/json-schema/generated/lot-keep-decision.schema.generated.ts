// Generated from lot-keep-decision.schema.json by npm run schema:generate. Do not edit.

import type { LotExitError, LotExitVersion } from './lot-exit.schema.generated.ts'
import type { LotStatusKept } from './lot-status.schema.generated.ts'

/** The answer of lot keep and lot unkeep --json */
export type LotKeepDecision = LotKeepDecisionJson | LotExitError

/** The keep decided: the lot, its keep after the verb, whether a line was written, and the next command. */
export type LotKeepDecisionJson = {
	schema: LotExitVersion
	lot: string
	kept: LotStatusKept
	written: boolean
	next: string | null
}
