// Generated from lot-answer.schema.json by npm run schema:generate. Do not edit.

import type { LotExitError, LotExitUsage, LotExitVersion } from './lot-exit.schema.generated.ts'
import type { LotStatusJson } from './lot-status.schema.generated.ts'

/** The answer of lot answer --json */
export type LotAnswer = LotAnswerJson | LotExitError | LotExitUsage

/** The answer recorded: whether it was new, the wait line as next, and the lot's status after it. */
export type LotAnswerJson = {
	schema: LotExitVersion
	recorded: 'new' | 'already'
	next: string
	also: readonly string[]
	status: LotStatusJson
}
