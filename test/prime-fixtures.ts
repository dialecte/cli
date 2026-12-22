import { sessionTimeOf } from './lot-session-events.ts'
/** Whole inputs of `primeOf` for the pure prime tests: a working lot with nothing recorded, changed per row. */
import {
	PRIME_BASE_COMMIT,
	PRIME_LOT,
	PRIME_PATHS,
	PRIME_SINCE_SECOND,
} from './prime-fixtures.constants.ts'

import type { LotStatusJson } from '../src/commands/lot-status.types.ts'
import type { LotSession } from '../src/lib/session/lot-session.types.ts'
import type { PrimeParams } from '../src/lib/session/prime.types.ts'
import type { NextStation } from '../src/lib/store/next-station.types.ts'
import type { PrimeParamsOverrides } from './prime-fixtures.types.ts'

/** The walk's answer for a station to run; the fields not named are empty. */
export function nextStationOf(fields: Partial<NextStation>): NextStation {
	return {
		kind: 'station',
		station: null,
		check: null,
		step: null,
		round: null,
		why: 'a reason',
		unplaced: 0,
		noEnd: [],
		...fields,
	}
}

/** A status JSON of a working lot with three steps, medium effort, nothing open. */
export function statusOf(fields: Partial<LotStatusJson>): LotStatusJson {
	return {
		lot: PRIME_LOT,
		index: PRIME_LOT.slice(0, 4),
		feature: 'session-fixture',
		repository: PRIME_PATHS.repository,
		branch: 'feat/session-fixture',
		base: { ref: 'main', commit: PRIME_BASE_COMMIT },
		worktree: PRIME_PATHS.worktree,
		folder: PRIME_PATHS.folder,
		state: 'working',
		since: sessionTimeOf({ second: PRIME_SINCE_SECOND }),
		limit: false,
		runner: 'manual',
		position: null,
		questions: [],
		answered: 0,
		handover: null,
		effort: { level: 'medium', source: 'brief', riskClass: null, below: false },
		simulated: false,
		scenario: null,
		checks: { worktree: 'present', link: 'present', wouldRefuse: [] },
		notes: [],
		scope: { brief: ['src/'], effective: ['src/'], changes: [] },
		next: null,
		also: [],
		station: null,
		rounds: { review: 0, cap: 2, effort: 'medium', steps: 3, beyondCap: [], independent: 0 },
		kept: null,
		session: null,
		...fields,
	}
}

/** A session read: recorded at second 3, nothing driven, not due. */
export function primeSessionOf(fields: Partial<LotSession>): LotSession {
	return {
		started: { at: sessionTimeOf({ second: 3 }), hosts: [] },
		steps: 0,
		rounds: 0,
		stations: 0,
		tokens: { value: null, exact: false, notExact: 0, stations: 0 },
		budget: { steps: 2, rounds: 2 },
		due: null,
		renew: null,
		running: null,
		...fields,
	}
}

/** The whole input of `primeOf`: a working lot with no record, a session and no hand-over read. */
export function primeParamsOf(overrides: PrimeParamsOverrides = {}): PrimeParams {
	const station =
		overrides.station === undefined
			? (overrides.status?.station ?? null)
			: overrides.station === null
				? null
				: nextStationOf(overrides.station)
	return {
		status: statusOf({ ...overrides.status, station }),
		session: primeSessionOf(overrides.session ?? {}),
		records: { events: [], answers: [], transitions: [], ...overrides.records },
		findings: overrides.findings ?? [],
		handedOver: overrides.handedOver ?? null,
		files: {
			brief: PRIME_PATHS.brief,
			plan: PRIME_PATHS.plan,
			design: null,
			...overrides.files,
		},
	}
}
