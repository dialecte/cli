/** The agent's own sign-in asked during the probes. */
import { isRecord } from '../../is-record.ts'
import { PRINT_SIGN_IN_TEXT } from '../fallback/print-agents.constants.ts'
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

/** A failed session keeps its refusal's id, a station run its outcome under its result, a print run its result line. */
function isSignInAsked(session: unknown): boolean {
	if (!isRecord(session)) return false
	if (session.refusalId === 'sign-in-needed') return true
	if (isSignInLine(session.observation)) return true
	const turn = isRecord(session.result) ? session.result : session
	return isRecord(turn.outcome) && turn.outcome.kind === 'sign-in-needed'
}

/** Only an error line: a good answer may quote the same words. */
function isSignInLine(observation: unknown): boolean {
	if (!isRecord(observation) || observation.isError !== true) return false
	const { resultText } = observation
	return typeof resultText === 'string' && PRINT_SIGN_IN_TEXT.test(resultText)
}
