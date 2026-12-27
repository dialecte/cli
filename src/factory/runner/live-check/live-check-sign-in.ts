/** The agent's own sign-in asked during the probes. */
import { isRecord } from '../../is-record.ts'
import { refusalOf } from '../refusal.ts'
import { runRefusalOf } from '../station/start-refusal.ts'

import type { StationRunRefusal } from '../station/station-run.types.ts'
import type { LiveProbeRecord } from './live-check.types.ts'

/** A sign-in asked by any probe: at a session's start, or at its turn, which opening a session did not show. */
export function signInRefusalIn(
	records: readonly LiveProbeRecord[],
): StationRunRefusal | undefined {
	const asked = records.some(function askedIn(record) {
		return Object.values(record).some(isSignInAsked)
	})
	if (!asked) return undefined
	const refusal = refusalOf({ refusal: 'sign-in-needed', detail: 'asked by a probe' })
	return runRefusalOf({ refusal, otherwise: 'agent-refused' })
}

/** A failed session keeps its refusal's id; a station run keeps its outcome under its result. */
function isSignInAsked(session: unknown): boolean {
	if (!isRecord(session)) return false
	if (session.refusalId === 'sign-in-needed') return true
	const turn = isRecord(session.result) ? session.result : session
	return isRecord(turn.outcome) && turn.outcome.kind === 'sign-in-needed'
}
