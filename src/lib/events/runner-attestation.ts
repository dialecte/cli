/**
 * The checks of a station call the runner attests (RVE-1a): the attestation's shape, whose turn gave the verdict,
 * what the runner saw of the run, the call's `--session`, and, at an end, the start it closes. Pure; the cli reads
 * its own start time and passes it.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	OUTSIDE_COUNT_NAMES,
	RUNNER_ATTESTATION_FAULTS,
	TOKEN_EXACTNESS_WORDS,
	VERDICT_ORIGINS,
} from './runner-attestation.constants.ts'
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
	const { session, agent, verdictFrom, outside, tokenExactness } = params.runner
	return {
		session,
		agent,
		processStarted: params.ownStarted,
		...(verdictFrom !== undefined && { verdictFrom }),
		...(outside !== undefined && { outside }),
		...(tokenExactness !== undefined && { tokenExactness }),
	}
}

/**
 * Every fault of an attested call, all at once: the shape, the verdict origin (required at an own-word end, refused
 * at a start, an again-word end and an `--exit`-only end), what the runner saw (at an end only), this process's start
 * time, the call's `--session`, and at an end the start it closes (the same session, process id and process start
 * time). `event` is the event to write.
 */
export function runnerAttestationFaults(params: {
	runner: unknown
	request: StationRequest
	/** The start the end closes; none for a start. */
	closes?: LotEvent
	ownStarted: string | undefined
	event: LotEvent
}): string[] {
	const { runner, request, ownStarted } = params
	if (typeof runner !== 'object' || runner === null) return [RUNNER_ATTESTATION_FAULTS.notObject]
	const attested = runner as Record<string, unknown>
	const faults = [
		...identifierFaults({ attested }),
		...originFaults({ attested, request }),
		...observedFaults({ attested, request }),
		...(ownStarted === undefined ? [RUNNER_ATTESTATION_FAULTS.startTimeUnreadable] : []),
		...(typeof attested.session === 'string' ? sessionFaults({ attested, request }) : []),
	]
	if (params.closes !== undefined && ownStarted !== undefined)
		faults.push(
			...pairingFaults({ attested, ownStarted, start: params.closes, event: params.event }),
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

/** The faults of `outside`, then `tokenExactness`: one line at most each, a malformed value before a start's. */
function observedFaults(params: {
	attested: Record<string, unknown>
	request: StationRequest
}): string[] {
	const { outside, tokenExactness } = params.attested
	const atStart = params.request.phase === 'start'
	function faultsOf(field: { name: string; value: unknown; shapeFault: string | null }): string[] {
		if (field.value === undefined) return []
		if (field.shapeFault !== null) return [field.shapeFault]
		return atStart
			? [
					fillMessage({
						template: RUNNER_ATTESTATION_FAULTS.observedAtStart,
						values: { field: field.name },
					}),
				]
			: []
	}
	const isWord =
		typeof tokenExactness === 'string' && TOKEN_EXACTNESS_WORDS.includes(tokenExactness)
	return [
		...faultsOf({
			name: 'outside',
			value: outside,
			shapeFault:
				outsideCountsOf({ value: outside }) === null
					? RUNNER_ATTESTATION_FAULTS.outsideShape
					: null,
		}),
		...faultsOf({
			name: 'tokenExactness',
			value: tokenExactness,
			shapeFault: isWord
				? null
				: fillMessage({
						template: RUNNER_ATTESTATION_FAULTS.tokenExactness,
						values: { value: String(tokenExactness), words: TOKEN_EXACTNESS_WORDS.join('|') },
					}),
		}),
	]
}

/** The value as `outside`: exactly its three counts, each a whole number of 0 or more; else `null`. */
export function outsideCountsOf(params: {
	value: unknown
}): NonNullable<RunnerAttestation['outside']> | null {
	const { value } = params
	if (typeof value !== 'object' || value === null) return null
	const counts = value as Record<string, unknown>
	const whole =
		Object.keys(counts).length === OUTSIDE_COUNT_NAMES.length &&
		OUTSIDE_COUNT_NAMES.every(
			(name) => Number.isInteger(counts[name]) && (counts[name] as number) >= 0,
		)
	return whole ? (value as NonNullable<RunnerAttestation['outside']>) : null
}

/** The faults of the call's `--session`: required at a start; when given, the attestation's. */
function sessionFaults(params: {
	attested: Record<string, unknown>
	request: StationRequest
}): string[] {
	const given = params.request.fields.session
	const session = String(params.attested.session)
	if (typeof given !== 'string')
		return params.request.phase === 'start'
			? [fillMessage({ template: RUNNER_ATTESTATION_FAULTS.sessionRequired, values: { session } })]
			: []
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
	start: LotEvent
	event: LotEvent
}): string[] {
	const { attested, ownStarted, start, event } = params
	const run = typeof event.run === 'string' ? event.run : event.id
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
