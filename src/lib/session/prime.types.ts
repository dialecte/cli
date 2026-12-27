import type {
	LotStatusJson,
	LotStatusSession,
} from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { Prime } from '../../factory/json-schema/generated/prime.schema.generated.ts'
import type { LotEvent } from '../events/event.types.ts'
import type { ReviewLedgerRow } from '../review-rounds/review-rounds.types.ts'
import type { AnswerRecord, Transition } from '../store/store.types.ts'
import type { HandedOver } from './handed-over.types.ts'

/** One line of what happened in the previous session: when, and what. */
export type PrimeEntry = { at: string; text: string }

/** An open finding of the lot's ledger, as the brief of a fresh session needs it. */
export type PrimeFinding = {
	id: string
	round: number | null
	severity: string
	at: string
	text: string
	state: string
}

/** The lot's records `previous` and `attempt` are read from: events in `readEvents` order, answers, transitions. */
export type PrimeRecords = {
	events: readonly LotEvent[]
	answers: readonly AnswerRecord[]
	transitions: readonly Transition[]
}

/** What `primeOf` composes from: everything read, nothing read here. */
export type PrimeParams = {
	status: LotStatusJson
	session: LotStatusSession
	records: PrimeRecords
	/** The ledger's rows (every state); the open ones become `findings`. */
	findings: readonly ReviewLedgerRow[]
	handedOver: HandedOver | null
	files: Prime['files']
	/** Absent when the lot shows none. */
	handoff?: Prime['handoff']
	/** The lot's local test set; absent when the lot is told none. */
	tests?: string
}

/** What `attemptOf` reads: the walk's answer, the running start of the session read, the lot's events. */
export type PrimeAttemptParams = {
	station: LotStatusJson['station']
	running: LotStatusSession['running']
	events: readonly LotEvent[]
}
