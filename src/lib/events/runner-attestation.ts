/**
 * The checks of a station call the runner attests (RVE-1a): the attestation's shape, whose turn gave the verdict,
 * the call's `--session`, and, at an end, the start it closes. Pure; the cli reads its own start time and passes it.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { startsOf } from './paired-key.ts'
import { RUNNER_ATTESTATION_FAULTS, VERDICT_ORIGINS } from './runner-attestation.constants.ts'
import { STATION_WORD_LIMIT } from './station-event.constants.ts'
import { isOwnWordVerdict } from './station-words.ts'

import type { RunnerAttestation } from '../../factory/runner/runner-attestation.types.ts'
import type { LotEvent } from './event.types.ts'
import type { RunnerRecord } from './runner-attestation.types.ts'
import type { StationRequest } from './station-event.types.ts'

/** The `runner` a written event carries: the attestation, then this process's start time. */
export function runnerRecordOf(params: {
	runner: RunnerAttestation
	ownStarted: string
}): RunnerRecord {
	const { session, agent, verdictFrom } = params.runner
	return {
		session,
		agent,
		processStarted: params.ownStarted,
		...(verdictFrom !== undefined && { verdictFrom }),
	}
}

/**
 * Every fault of an attested call, all at once: the shape, the verdict origin (required at an own-word end, refused
 * at a start, an again-word end and an `--exit`-only end), this process's start time, the call's `--session`, and at
 * an end the start it closes (the same session, process id and process start time). `event` is the event to write.
 */
export function runnerAttestationFaults(params: {
	runner: unknown
	request: StationRequest
	events: LotEvent[]
	ownStarted: string | undefined
	event: LotEvent
}): string[] {
	const { runner, request, ownStarted } = params
	if (typeof runner !== 'object' || runner === null) return [RUNNER_ATTESTATION_FAULTS.notObject]
	const attested = runner as Record<string, unknown>
	const faults = [
		...identifierFaults({ attested }),
		...originFaults({ attested, request }),
		...(ownStarted === undefined ? [RUNNER_ATTESTATION_FAULTS.startTimeUnreadable] : []),
		...(typeof attested.session === 'string' ? sessionFaults({ attested, request }) : []),
	]
	if (request.phase === 'end' && ownStarted !== undefined)
		faults.push(
			...pairingFaults({ attested, ownStarted, events: params.events, event: params.event }),
		)
	return faults
}

/** The faults of a `session` or `agent` that is no non-empty text within the word limit. */
function identifierFaults(params: { attested: Record<string, unknown> }): string[] {
	return ['session', 'agent']
		.filter(function isNotText(field) {
			const value = params.attested[field]
			return typeof value !== 'string' || value === '' || value.length > STATION_WORD_LIMIT
		})
		.map(function faultOf(field) {
			return fillMessage({
				template: RUNNER_ATTESTATION_FAULTS.notText,
				values: { field, limit: String(STATION_WORD_LIMIT) },
			})
		})
}

/** The faults of `verdictFrom`: a word of the origins; required at an own-word end, absent anywhere else. */
function originFaults(params: {
	attested: Record<string, unknown>
	request: StationRequest
}): string[] {
	const { attested, request } = params
	const origin = attested.verdictFrom
	const origins = VERDICT_ORIGINS.join('|')
	if (origin !== undefined && (typeof origin !== 'string' || !VERDICT_ORIGINS.includes(origin)))
		return [
			fillMessage({
				template: RUNNER_ATTESTATION_FAULTS.origin,
				values: { value: String(origin), origins },
			}),
		]
	if (request.phase === 'start')
		return origin === undefined ? [] : [RUNNER_ATTESTATION_FAULTS.originAtStart]
	if (isOwnWordVerdict({ verdict: request.fields.verdict }))
		return origin === undefined
			? [fillMessage({ template: RUNNER_ATTESTATION_FAULTS.originRequired, values: { origins } })]
			: []
	return origin === undefined ? [] : [RUNNER_ATTESTATION_FAULTS.originRefused]
}

/** The faults of the call's `--session`: required, and the attestation's. */
function sessionFaults(params: {
	attested: Record<string, unknown>
	request: StationRequest
}): string[] {
	const given = params.request.fields.session
	const session = String(params.attested.session)
	if (typeof given !== 'string')
		return [
			fillMessage({ template: RUNNER_ATTESTATION_FAULTS.sessionRequired, values: { session } }),
		]
	return given === session
		? []
		: [
				fillMessage({
					template: RUNNER_ATTESTATION_FAULTS.sessionDiffers,
					values: { given, session },
				}),
			]
}

/** The faults of the start an attested end closes: it exists, carries the same attestation session and process, and the same envelope process id. */
function pairingFaults(params: {
	attested: Record<string, unknown>
	ownStarted: string
	events: LotEvent[]
	event: LotEvent
}): string[] {
	const { attested, ownStarted, event } = params
	const run = typeof event.run === 'string' ? event.run : event.id
	const start = startsOf({ events: params.events }).get(run)
	if (start === undefined) return [RUNNER_ATTESTATION_FAULTS.endAlone]
	const started = start.runner as Partial<RunnerRecord> | undefined
	const values = { run, session: String(attested.session), started: String(started?.session) }
	if (typeof started !== 'object' || started === null)
		return [fillMessage({ template: RUNNER_ATTESTATION_FAULTS.startNotAttested, values })]
	if (started.session !== attested.session)
		return [fillMessage({ template: RUNNER_ATTESTATION_FAULTS.startOtherSession, values })]
	return start.pid === event.pid && started.processStarted === ownStarted
		? []
		: [fillMessage({ template: RUNNER_ATTESTATION_FAULTS.startOtherProcess, values })]
}
