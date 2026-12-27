// Generated from prime.schema.json by npm run schema:generate. Do not edit.

import type {
	LotStatusBase,
	LotStatusSession,
	LotStatusState,
	LotStatusStation,
} from './lot-status.schema.generated.ts'

/** The answer of lot prime --json (the session handover read) */
export type Prime = {
	lot: string
	state: LotStatusState
	since: string
	effort: string | null
	design: string | null
	repository: string
	worktree: string | null
	branch: string
	base: LotStatusBase
	station: LotStatusStation | null
	attempt: number | null
	next: string | null
	also: readonly string[]
	tests?: string
	questions: readonly { id: string; audience: string; text: string }[]
	findings: readonly PrimeFinding[]
	scope: readonly string[]
	previous: {
		from: string | null
		entries: readonly PrimeEntry[]
	}
	session: LotStatusSession
	handedOver: PrimeHandedOver | PrimeUnreadable | null
	files: {
		brief: string
		plan: string | null
		design: string | null
	}
	thenLine: string | null
	handoff?: PrimeHandoff | PrimeUnreadable
}

export type PrimeEntry = {
	at: string
	text: string
}

export type PrimeFinding = {
	id: string
	round: number | null
	severity: string
	at: string
	text: string
	state: string
}

export type PrimeHandedOver = {
	partial: boolean
	current: string
	recorded: string | null
	last: {
		kind: 'station.end' | 'check'
		at: string
		station?: string
	} | null
	uncommitted: number
}

export type PrimeHandoff = {
	station: string
	at: string
	summary: string
	left: readonly { text: string; at?: string }[]
	endedSince?: readonly string[]
	newer?: boolean
}

export type PrimeUnreadable = {
	unreadable: string
}
