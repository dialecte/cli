import type { LotStatusJson } from '../../commands/lot-status.types.ts'
import type { LotEvent } from '../events/event.types.ts'
import type { ReviewLedgerRow } from '../review-rounds/review-rounds.types.ts'
import type { NextStation } from '../store/next-station.types.ts'
import type { AnswerRecord, LotStateName, Transition } from '../store/store.types.ts'
import type { HandedOver } from './handed-over.types.ts'
import type { LotSession } from './lot-session.types.ts'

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

/** What a fresh session is briefed with (CB1 section 5.3); `lot prime --json` prints it, `primeLines` words it. */
export type PrimeJson = {
	lot: string
	state: LotStateName
	since: string
	effort: string | null
	/** The status design line; null when the lot has none. */
	design: string | null
	repository: string
	worktree: string | null
	branch: string
	base: { ref: string; commit: string }
	station: NextStation | null
	attempt: number | null
	next: string | null
	also: string[]
	questions: Array<{ id: string; audience: string; text: string }>
	findings: PrimeFinding[]
	/** The effective scope. */
	scope: string[]
	previous: { from: string | null; entries: PrimeEntry[] }
	/** The driving session's budget. */
	session: LotSession
	/** Null: a simulated or a closed lot (no worktree read). */
	handedOver: HandedOver | null
	/** Absolute paths in the lot folder. */
	files: { brief: string; plan: string | null; design: string | null }
	/** `dialecte lot session <name> start`; while a station runs, the running end command (D22); null for a closed lot. */
	thenLine: string | null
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
	session: LotSession
	records: PrimeRecords
	/** The ledger's rows (every state); the open ones become `findings`. */
	findings: readonly ReviewLedgerRow[]
	handedOver: HandedOver | null
	files: PrimeJson['files']
}

/** What `attemptOf` reads: the walk's answer, the running start of the session read, the lot's events. */
export type PrimeAttemptParams = {
	station: LotStatusJson['station']
	running: LotSession['running']
	events: readonly LotEvent[]
}
