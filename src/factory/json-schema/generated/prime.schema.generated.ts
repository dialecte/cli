// Generated from prime.schema.json by npm run schema:generate. Do not edit.

/** The answer of lot prime --json (the session handover read) */
export type Prime = {
	lot: string
	state: 'working' | 'ready' | 'failed' | 'canceled' | 'input-required' | 'committed'
	since: string
	effort: string | null
	design: string | null
	repository: string
	worktree: string | null
	branch: string
	base: {
		ref: string
		commit: string
	}
	station: PrimeStation | null
	attempt: number | null
	next: string | null
	also: readonly string[]
	questions: readonly { id: string; audience: string; text: string }[]
	findings: readonly PrimeFinding[]
	scope: readonly string[]
	previous: {
		from: string | null
		entries: readonly PrimeEntry[]
	}
	session: PrimeSession
	handedOver: PrimeHandedOver | PrimeUnreadable | null
	files: {
		brief: string
		plan: string | null
		design: string | null
	}
	thenLine: string | null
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

export type PrimeSession = {
	started: {
		at: string
		hosts: readonly string[]
	} | null
	steps: number
	rounds: number
	stations: number
	tokens: {
		value: number | null
		exact: boolean
		notExact: number
		stations: number
	}
	budget: {
		steps: number
		rounds: number
	}
	due: 'steps' | 'rounds' | null
	renew: {
		at: string
		reason: string
		due: 'steps' | 'rounds' | null
		forced: boolean
		partial: boolean
	} | null
	running: {
		run: string
		station: string
		at: string
	} | null
}

export type PrimeStation = {
	kind:
		| 'none'
		| 'answer'
		| 'running'
		| 'station'
		| 'check'
		| 'snapshot'
		| 'question'
		| 'handover-write'
		| 'land'
		| 'unknown'
	station: string | null
	check: string | null
	step: number | null
	round: number | null
	why: string
	unplaced: number
	noEnd: readonly string[]
}

export type PrimeUnreadable = {
	unreadable: string
}
