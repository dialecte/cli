import type { Prime } from '../../factory/json-schema/generated/prime.schema.generated.ts'
import type { LotEvent } from '../events/event.types.ts'
import type { HandoffOutcome } from './lot-handoff.constants.ts'

/** What the caller's file holds; the cli adds the station and the run. */
export type HandoffNote = {
	summary: string
	left: readonly { text: string; at?: string }[]
}

/** A file read into a note, or every fault of it. */
export type HandoffFileRead = { note: HandoffNote } | { faults: string[] }

export type RecordHandoffParams = {
	/** The lot's repository (never its worktree, which may be gone). */
	root: string
	lotFolder: string
	/** The lot's full name. */
	lot: string
	station: string
	run: string
	note: HandoffNote
	now: Date | undefined
	/** True when the call writes no event: the run is ended already. */
	ended: boolean
}

/** Why a record was not appended; `retries` when the same command may then succeed. */
export type HandoffFailure = { why: string; ended: boolean; retries: boolean }

/** Recorded, refused (the note's words: exit 2) or failed (the store: exit 1). */
export type RecordedHandoff =
	| { outcome: HandoffOutcome }
	| { refused: string[] }
	| { failed: string }

/** Why a lot takes no hand-off: its id names no stream, or git could not say. */
export type HandoffStreamFault = { unnameable: boolean; why: string }

/** The body of a stored hand-off record. */
export type HandoffBody = HandoffNote & { fromStation: string; run: string }

export type ReadHandoffParams = {
	/** The lot's repository. */
	root: string
	lot: string
	/** The lot's events in `readEvents` order. */
	events: readonly LotEvent[]
}

/** What the prime shows of the lot's stream: a hand-off, or why it cannot be read. */
export type ShownHandoff = NonNullable<Prime['handoff']>
