// Generated from lot-design.schema.json by npm run schema:generate. Do not edit.

import type { LotExitError, LotExitVersion } from './lot-exit.schema.generated.ts'
import type { LotStatusDesign } from './lot-status.schema.generated.ts'

/** The answer of lot design --json */
export type LotDesign = LotDesignJson | LotExitError

/** Where the lot's design stands, and the reviews' verdict while it is not approved. */
export type LotDesignJson = {
	schema: LotExitVersion
	design: LotStatusDesign
	verdict: LotDesignVerdict | null
}

/** The reviews of the recorded design: where they stand and the files that decide it. */
export type LotDesignVerdict = {
	state: LotDesignVerdictState
	files: readonly string[]
}

export type LotDesignVerdictState = 'ready' | 'missing' | 'blocked'
