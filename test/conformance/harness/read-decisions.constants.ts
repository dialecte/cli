/** What of a lot's events is no decision. */
import { STEP_WAIT_KIND } from '../../../src/lib/events/events.constants.ts'
import { RUNNER_FIELD } from '../../../src/lib/events/station-event.constants.ts'

import type { EventEnvelope } from '../../../src/lib/events/event.types.ts'
import type { NotADecision } from './read-decisions.types.ts'

/** The envelope's fields that are no decision, whatever the kind. */
export const ENVELOPE_NOT_A_DECISION: readonly string[] = [
	'id',
	'at',
	'pid',
] satisfies (keyof EventEnvelope)[]

/** Who did a station, with what, and what it cost. */
const STATION_NOT_A_DECISION: readonly string[] = [
	'run',
	'attempt',
	'agent',
	'executor',
	'vendor',
	'model',
	'tier',
	'effort',
	'session',
	'skills',
	'tokens',
	'money',
	'duration',
	RUNNER_FIELD,
]

/** Where a step ran and how long it took. */
const STEP_NOT_A_DECISION: readonly string[] = ['run', 'worktree', 'durationMs']

/**
 * Per kind of event, the fields of its own left out of the decisions, beside the envelope's above. A field named
 * nowhere is a decision.
 */
export const NOT_A_DECISION: NotADecision = {
	'station.start': STATION_NOT_A_DECISION,
	// `ledgerTail` is a hash over times
	'station.end': [...STATION_NOT_A_DECISION, 'ledgerTail'],
	'step.start': STEP_NOT_A_DECISION,
	'step.end': STEP_NOT_A_DECISION,
	'step.foreign': ['worktree'],
	forecast: ['run', 'durationMs'],
}

/** The kinds left out whole: the machine's load decides whether a step waits. */
export const DROPPED_KINDS: readonly string[] = [STEP_WAIT_KIND]

/** The kind whose absent `exit` reads as 0 (a hand states none), and without which nothing was read. */
export const STATION_END_KIND = 'station.end'
