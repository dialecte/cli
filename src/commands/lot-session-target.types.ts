import type { LotStatusSession } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LotEvent } from '../lib/events/event.types.ts'
import type { StoreEntry } from '../lib/handover/handover.types.ts'
import type { KeepDecision } from '../lib/store/keep-decisions.types.ts'
import type { TimelineEntry } from '../lib/store/next-station.types.ts'
import type { LotStateInput, LotStateName } from '../lib/store/store.types.ts'

/** What a session verb reads of a lot whose records hold: the records once, and the session they give. */
export type SessionTarget = {
	lotFolder: string
	name: string
	state: LotStateName
	input: LotStateInput
	keep: KeepDecision | undefined
	entries: readonly StoreEntry[]
	events: readonly LotEvent[]
	timeline: TimelineEntry[]
	session: LotStatusSession
}

/** What a session verb takes: where it runs, the words after the verb, the seams. */
export type SessionVerbParams = {
	cwd: string
	argv: string[]
	env?: NodeJS.ProcessEnv
	now?: Date
}
