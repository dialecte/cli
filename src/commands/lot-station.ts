/**
 * `dialecte lot station <id> start|end <station> ... | --from <file.json> [--json]` (33L0 sections 3, 4 "Station
 * events", 5, 12): records one station event in the lot's `events.jsonl`. The pairing and retry rules read the file
 * before the one append (no lock); concurrent retries are resolved by readers.
 */
import { join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { verbPlaceOf } from '../lib/cli-floor/verb-places.ts'
import { EVENT_LINE_LIMIT } from '../lib/events/events.constants.ts'
import { pairRuns } from '../lib/events/pair-runs.ts'
import { startsByRun, startsOf, withStartKey } from '../lib/events/paired-key.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { runnerAttestationFaults, runnerRecordOf } from '../lib/events/runner-attestation.ts'
import { ORDERED_FIELD, STATION_COST_FIELDS } from '../lib/events/station-event.constants.ts'
import { readStationRequest } from '../lib/events/station-event.ts'
import { verdictOptionOf } from '../lib/events/station-words.ts'
import { worktreeCliOf } from '../lib/events/worktree-cli.ts'
import {
	eventLineOf,
	makeEnvelope,
	overLimitMessage,
	writeEvent,
} from '../lib/events/write-event.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { computeStateTree, hashStateTree } from '../lib/gate-records/state-hash.ts'
import { isPathArgument } from '../lib/handover/handover-store-read.ts'
import { hashFile } from '../lib/handover/write-handover.ts'
import { createHost } from '../lib/host/select-host.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { ownProcessStartTime } from '../lib/process-start-time.ts'
import { readCliVersion } from '../lib/read-cli-version.ts'
import { REVIEW_STATIONS } from '../lib/review-rounds/review-record.constants.ts'
import { refreshReviewRecord } from '../lib/review-rounds/review-record.ts'
import { STATION_VERB } from '../lib/review-rounds/review-rounds.constants.ts'
import { isRoundStation, roundRefusal } from '../lib/review-rounds/round-cap.ts'
import { SKILL_NAME_PATTERN } from '../lib/skills/skill-file.constants.ts'
import { AGENT_SKILL_FOLDERS } from '../lib/skills/sync-skills.constants.ts'
import { frozenEditRefusal } from '../lib/store/frozen-edit-refusal.ts'
import { lotFailureExit, lotRefusalExit, lotUsageExit } from '../lib/store/lot-exits.ts'
import {
	readBriefStepCount,
	readLotStateInput,
	registryOfLotFolder,
} from '../lib/store/lot-records.ts'
import { lotState } from '../lib/store/lot-state.ts'
import { REOPEN_LINES } from '../lib/store/reopen-lot.constants.ts'
import { dequeueForReopen, reopenOf } from '../lib/store/reopen-lot.ts'
import { openReopenOf } from '../lib/store/reopen-state.ts'
import { noLotRefusal, requiredLotOf } from '../lib/store/resolve-lot.ts'
import {
	OPEN_EDIT_AFTER_END,
	OPEN_EDIT_UNREAD,
	RUNNING_EDIT_REFUSAL,
} from '../lib/store/running-edit-refusal.constants.ts'
import { openEditLine, openEditStart } from '../lib/store/running-edit-refusal.ts'
import { stationKindRefusal } from '../lib/store/station-kind-refusal.ts'
import { stationOrderLineOf, stationOrderRefusalOf } from '../lib/store/station-order.ts'
import { readStationOrderInput } from '../lib/store/station-records.ts'
import { STATION_NEXT_COMMANDS, STORE_FILES } from '../lib/store/store.constants.ts'
import { appendTransition } from '../lib/store/transitions.ts'
import { hashText, readLedger } from '../lib/tdd/tdd-files.ts'
import { lotStationSkip } from './lot-station-skip.ts'
import {
	NOT_HOST_GIVEN_FIELDS,
	SKILL_FILE_NAME,
	SKIP_FORM,
	STATION_LINES,
	STATION_PAIRING_FIELDS,
	STATION_REFUSALS,
	STATION_START_REFUSED_STATES,
	STATION_VERB_WORD,
} from './lot-station.constants.ts'

import type { RunnerAttestation } from '../factory/runner/runner-attestation.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { LotEvent } from '../lib/events/event.types.ts'
import type { RunnerRecord } from '../lib/events/runner-attestation.types.ts'
import type {
	NamedSkill,
	StationFaults,
	StationRequest,
} from '../lib/events/station-event.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { ReopenDecision } from '../lib/store/reopen-decision.types.ts'
import type { ReopenedLanding } from '../lib/store/reopen-lot.types.ts'
import type { LotIdentity, LotStateInput, TransitionDraft } from '../lib/store/store.types.ts'
import type {
	LotStationParams,
	OpenEditNote,
	StationCall,
	StationDecision,
	StationOutcome,
} from './lot-station.types.ts'

/** `dialecte lot station <id> start|end <station> ...` / `--from <file.json>`: records one station event. */
export function lotStation(params: LotStationParams): CommandResult {
	// the skip form is a person's signature, not a station event (NXT-1 D2)
	if (verbPlaceOf({ argv: [STATION_VERB_WORD, ...params.argv] })?.form === SKIP_FORM)
		return lotStationSkip({ cwd: params.cwd, argv: params.argv, now: params.now })
	return stationEventCall(params)
}

/** `lot station <id> start|end <station> ...` / `--from <file.json>`: the one station event the words ask for. */
function stationEventCall(params: LotStationParams): CommandResult {
	const json = params.argv.includes(JSON_FLAG)
	const request = readStationRequest({ argv: params.argv, cwd: params.cwd })
	if ('faults' in request) return faultsExit({ request, json })
	const required = requiredLotOf({ argument: request.id, cwd: params.cwd, mode: 'write' })
	if ('exitCode' in required) return lotRefusalExit({ lines: required.lines, json })
	const lotFolder = required.lot
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (!input) return lotRefusalExit({ lines: [noLotRefusal(request.id)], json })
	const { identity } = input
	const { state } = lotState(input)
	const file = join(lotFolder, STORE_FILES.events)
	try {
		const events = needsEvents(request) ? readEvents({ file }).events : []
		const roundLine = startRoundRefusal({ request, lotFolder, events })
		if (roundLine !== undefined) return lotRefusalExit({ lines: [roundLine], json })
		const event = eventOf({ request, identity, cwd: params.cwd, now: params.now })
		const decision = decide({ request, identity, state, event, events })
		if ('refusal' in decision) return lotRefusalExit({ lines: decision.refusal, json })
		const checked = callChecksOf({ request, input, lotFolder, decision, json, events, ...params })
		if ('exit' in checked) return checked.exit
		const { reopen } = checked
		let reopenNotes: string[] = []
		let outcome = decision.outcome
		if ('write' in decision) {
			const written = writeStation({
				decision: { write: { ...decision.write, ...checked.stamp } },
				reopen,
				input,
				lotFolder,
				file,
				host: params.host,
				json,
			})
			if ('exit' in written) return written.exit
			reopenNotes = written.notes
			if (written.reopened !== undefined) outcome = { ...outcome, reopened: written.reopened }
		}
		if (reopen.kind === 'already') outcome = { ...outcome, reopened: alreadyReopenedOf({ input }) }
		return answerAfterWrite({
			decision,
			outcome,
			request,
			input,
			lotFolder,
			json,
			reopen: { notes: reopenNotes, already: reopen.kind === 'already' },
		})
	} catch (error) {
		return lotFailureExit({
			lines: [
				fillMessage({
					template: STATION_LINES.writeFailed,
					values: { verb: STATION_VERB, file, message: (error as Error).message },
				}),
			],
			json,
		})
	}
}

/** The answer once the writes are done: a review end's record refreshed (a retried end heals one a crash left behind), the open edit station an end leaves, then the lines. */
function answerAfterWrite(params: {
	decision: StationDecision
	outcome: StationOutcome
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	json: boolean
	reopen: { notes: string[]; already: boolean }
}): CommandResult {
	const { decision, request, input, lotFolder } = params
	const { identity } = input
	const warning = isReviewEnd(request) ? refreshReviewRecord({ folder: lotFolder }) : undefined
	const open =
		'write' in decision && decision.write.kind === 'station.end'
			? openEditAfterEnd({ lotFolder, input, identity })
			: undefined
	return answerOf({
		outcome: params.outcome,
		request,
		identity,
		json: params.json,
		warning,
		open,
		reopen: params.reopen,
	})
}

/** The exit of a request that could not be read: a usage error, or a refusal listing each fault. */
function faultsExit(params: { request: StationFaults; json: boolean }): CommandResult {
	const { request, json } = params
	return request.usage
		? lotUsageExit({ reason: request.faults.join('; '), json })
		: lotRefusalExit({
				lines: [
					fillMessage({ template: STATION_REFUSALS.faults, values: { verb: STATION_VERB } }),
					...request.faults,
				],
				json,
			})
}

/**
 * The writes of a decided call, in order: the line limit, the reopen's queue step and transition, then the event. The
 * exit of a refusal or a failure, else the reopen's lines and the landing it supersedes. A failed event after a reopen
 * transition says so: the retry finds the lot reopened.
 */
function writeStation(params: {
	decision: { write: LotEvent }
	reopen: ReopenDecision
	input: LotStateInput
	lotFolder: string
	file: string
	host: HostAdapter | undefined
	json: boolean
}): { exit: CommandResult } | { notes: string[]; reopened: StationOutcome['reopened'] } {
	const { decision, reopen, file, json } = params
	const bytes = eventLineOf({ event: decision.write }).length
	if (bytes > EVENT_LINE_LIMIT)
		return {
			exit: lotRefusalExit({
				lines: [
					fillMessage({
						template: STATION_REFUSALS.overLimit,
						values: {
							verb: STATION_VERB,
							message: overLimitMessage({ bytes, limit: EVENT_LINE_LIMIT }),
						},
					}),
				],
				json,
			}),
		}
	let stepped: { notes: string[] } = { notes: [] }
	if (reopen.kind === 'reopen') {
		const result = reopenStep({ ...params, reopen })
		if ('exit' in result) return result
		stepped = result
	}
	try {
		writeEvent({ file, event: decision.write, limit: EVENT_LINE_LIMIT })
	} catch (error) {
		return {
			exit: lotFailureExit({
				lines: [
					fillMessage({
						template: STATION_LINES.writeFailed,
						values: { verb: STATION_VERB, file, message: (error as Error).message },
					}) + (reopen.kind === 'reopen' ? REOPEN_LINES.reopenedNoStart : ''),
				],
				json,
			}),
		}
	}
	return {
		notes: stepped.notes,
		reopened: reopen.kind === 'reopen' ? reopenedOf({ draft: reopen.draft }) : undefined,
	}
}

/**
 * What a start is checked against before anything is written: the runner's attestation first (a reopen start too),
 * then the reopen decision, then the running edit station and ST-1's kind guard, then the walk's order (NXT-1 D1) for
 * a start that reopens nothing; the refusal's exit, else the reopen decision, whether the order check accepted the
 * start (its event then carries the `ordered` mark) and the attestation the event carries.
 */
function startChecksOf(params: {
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	decision: StationDecision
	json: boolean
	runner?: RunnerAttestation
	events: LotEvent[]
}): { exit: CommandResult } | { reopen: ReopenDecision; ordered: boolean; runner?: RunnerRecord } {
	const { request, input, lotFolder, decision, json } = params
	if (!('write' in decision) || decision.write.kind !== 'station.start')
		return { reopen: { kind: 'none' }, ordered: false }
	const attested = attestedOf({ ...params, event: decision.write })
	if ('exit' in attested) return attested
	const { runner } = attested
	const steps = readBriefStepCount({ lotFolder })
	const reopen = reopenOf({ request, input, lotFolder, steps, at: decision.write.at })
	if (reopen.kind === 'refused') return { exit: lotRefusalExit({ lines: reopen.lines, json }) }
	const startLines = startRefusalOf({ lotFolder, input, station: request.station })
	if (startLines !== undefined) return { exit: lotRefusalExit({ lines: startLines, json }) }
	if (reopen.kind !== 'none') return { reopen, ordered: false, runner }
	const orderLine = orderRefusalOf({ request, input, lotFolder, steps })
	return orderLine === undefined
		? { reopen, ordered: true, runner }
		: { exit: lotRefusalExit({ lines: [orderLine], json }) }
}

/** The checks of the call's event: a start's, an end's; the refusal's exit, else the reopen decision and the fields the cli stamps on the event (the `ordered` mark, the attestation). */
function callChecksOf(params: {
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	decision: StationDecision
	json: boolean
	runner?: RunnerAttestation
	events: LotEvent[]
}): { exit: CommandResult } | { reopen: ReopenDecision; stamp: Record<string, unknown> } {
	const started = startChecksOf(params)
	if ('exit' in started) return started
	const ended = endChecksOf(params)
	if ('exit' in ended) return ended
	const runner = started.runner ?? ended.runner
	return {
		reopen: started.reopen,
		stamp: { ...(started.ordered && { [ORDERED_FIELD]: true }), ...(runner && { runner }) },
	}
}

/**
 * What an end that writes is checked against: the runner's attestation, then the frozen test code (FRZ-W: a test-code
 * file that differs from the freeze held at the last end, unless a test-writer is running); the refusal's exit, else the
 * attestation the event carries.
 */
function endChecksOf(params: {
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	decision: StationDecision
	json: boolean
	runner?: RunnerAttestation
	events: LotEvent[]
}): { exit: CommandResult } | { runner?: RunnerRecord } {
	const { decision, request, input, lotFolder, json } = params
	if (!('write' in decision) || decision.write.kind !== 'station.end') return {}
	const attested = attestedOf({ ...params, event: decision.write })
	if ('exit' in attested) return attested
	const frozen = frozenEditRefusal({
		input,
		lotFolder,
		verb: STATION_VERB,
		moment: 'end',
		station: request.station,
	})
	return frozen === undefined ? attested : { exit: lotRefusalExit({ lines: frozen, json }) }
}

/** The attestation a call carries checked (every fault at once), as its event records it; none for a call without one. */
function attestedOf(params: {
	request: StationRequest
	json: boolean
	runner?: RunnerAttestation
	events: LotEvent[]
	event: LotEvent
}): { exit: CommandResult } | { runner?: RunnerRecord } {
	const { runner, json } = params
	if (runner === undefined) return {}
	const ownStarted = ownProcessStartTime()
	const faults = runnerAttestationFaults({ ...params, runner, ownStarted })
	if (faults.length > 0 || ownStarted === undefined)
		return { exit: lotRefusalExit({ lines: faults, json }) }
	return { runner: runnerRecordOf({ runner, ownStarted }) }
}

/** The line of a start the walk's next does not ask for (NXT-1 D1); undefined when it follows it or is not enforced. */
function orderRefusalOf(params: {
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	steps: number
}): string | undefined {
	const { request, input } = params
	const { station, stepNexts } = readStationOrderInput({ lotFolder: params.lotFolder, input })
	const { step, round } = request.fields
	const refusal = stationOrderRefusalOf({
		next: station?.next ?? null,
		steps: params.steps,
		station: request.station,
		stepNexts,
		...(typeof step === 'number' && { step }),
		...(typeof round === 'number' && { round }),
	})
	if (refusal === undefined || station === null) return undefined
	return stationOrderLineOf({
		verb: STATION_VERB,
		lot: input.identity.name,
		station,
		...(refusal.waiting !== undefined &&
			typeof step === 'number' && {
				waiting: { station: request.station, step, next: refusal.waiting },
			}),
	})
}

/**
 * The reopen's two writes, in order: the queue step (only for a superseded head a person approved), then the reopen
 * transition; the exit of a refusal or a failure (nothing started), else the lines the queue step answered.
 */
function reopenStep(params: {
	reopen: { draft: TransitionDraft; approvedHead: boolean }
	input: LotStateInput
	lotFolder: string
	host: HostAdapter | undefined
	json: boolean
}): { exit: CommandResult } | { notes: string[] } {
	const { reopen, input, lotFolder, json } = params
	const { identity } = input
	const notes: string[] = []
	if (reopen.approvedHead && reopen.draft.reopened !== undefined) {
		const queue = dequeueForReopen({
			host: params.host ?? createHost(),
			worktree: identity.worktree ?? identity.repository,
			number: reopen.draft.reopened.number,
			lot: identity.name,
		})
		if ('refusal' in queue)
			return {
				exit:
					queue.exitCode === 1
						? lotFailureExit({ lines: [queue.refusal], json })
						: lotRefusalExit({ lines: [queue.refusal], json }),
			}
		if (queue.line !== undefined) notes.push(queue.line)
	}
	try {
		appendTransition({ lotFolder, next: () => reopen.draft })
	} catch (error) {
		return {
			exit: lotFailureExit({
				lines: [
					fillMessage({
						template: REOPEN_LINES.reopenFailed,
						values: { lot: identity.name, folder: lotFolder, message: (error as Error).message },
					}),
				],
				json,
			}),
		}
	}
	return { notes }
}

/** What the answer names of the landing a reopen supersedes. */
function reopenedOf(params: { draft: TransitionDraft }): StationOutcome['reopened'] {
	const { number, head, round } = params.draft.reopened as ReopenedLanding
	return { number, head, round }
}

/** The landing the lot's open reopen supersedes, for the answer of a start that finds the lot reopened already. */
function alreadyReopenedOf(params: { input: LotStateInput }): StationOutcome['reopened'] {
	const reopened = openReopenOf({ transitions: params.input.transitions })?.reopened
	return reopened === undefined
		? undefined
		: { number: reopened.number, head: reopened.head, round: reopened.round }
}

/**
 * What an end written leaves open (R2): the edit start the walk now reads as running, or the `!` line when it could
 * not be read (the end is written: never a failure); undefined when no edit station stays open.
 */
function openEditAfterEnd(params: {
	lotFolder: string
	input: LotStateInput
	identity: LotIdentity
}): OpenEditNote | undefined {
	const { lotFolder, input, identity } = params
	try {
		const start = openEditStart({ lotFolder, input })
		if (start === undefined) return undefined
		const values = {
			verb: STATION_VERB,
			station: start.station,
			lot: identity.name,
			run: start.run,
			at: start.at,
		}
		return {
			line: fillMessage({ template: OPEN_EDIT_AFTER_END, values }),
			open: {
				station: start.station,
				run: start.run,
				at: start.at,
				end: fillMessage({
					template: STATION_NEXT_COMMANDS.end,
					values: { name: identity.name, station: start.station, run: start.run },
				}),
			},
		}
	} catch (error) {
		const reason = (error as Error).message
		return {
			line: fillMessage({ template: OPEN_EDIT_UNREAD, values: { verb: STATION_VERB, reason } }),
			unread: true,
		}
	}
}

/**
 * The refusal of a round station's start taking a round it may not (LEH-SKW A4, `roundRefusal`); undefined for an end
 * (a started station always ends), another station, or a repeated `--event` (it answers the first event).
 */
function startRoundRefusal(params: {
	request: StationRequest
	lotFolder: string
	events: readonly LotEvent[]
}): string | undefined {
	const { request } = params
	if (request.phase !== 'start') return undefined
	const { station } = request
	if (!isRoundStation(station)) return undefined
	if (
		request.hostEvent !== null &&
		params.events.some((event) => event.hostEvent === request.hostEvent)
	)
		return undefined
	const { round } = request.fields
	return roundRefusal({
		folder: params.lotFolder,
		station,
		round: typeof round === 'number' ? round : undefined,
	})
}

/** True for the end of a review station: its verdict is a row of the lot's `review.jsonl`. */
function isReviewEnd(request: StationRequest): boolean {
	return request.phase === 'end' && REVIEW_STATIONS.includes(request.station)
}

/** True when the call must read the events first: an end (pairing, retries) or an `--event` id. */
function needsEvents(request: StationRequest): boolean {
	return request.phase === 'end' || request.hostEvent !== null
}

/** The event the call would write: the envelope, then its fields (skills with their hashes); no `run` yet. */
function eventOf(params: {
	request: StationRequest
	identity: LotIdentity
	cwd: string
	now: Date | undefined
}): LotEvent {
	const { request, identity, now } = params
	const fields = { ...request.fields }
	if (fields.skills !== undefined)
		fields.skills = (fields.skills as NamedSkill[]).map(function withHash(skill) {
			return {
				name: skill.name,
				hash: skillHashOf({ name: skill.name, cwd: params.cwd, repository: identity.repository }),
				how: skill.how,
			}
		})
	return {
		...makeEnvelope({
			lot: identity.name,
			kind: `station.${request.phase}`,
			by: 'host',
			cli: readCliVersion(),
			simulated: identity.simulated,
			hostEvent: request.hostEvent,
			worktreeCli: worktreeCliOf({ worktree: identity.worktree }),
			now:
				now === undefined
					? undefined
					: function givenTime() {
							return now
						},
		}),
		...fields,
		...stateOf({ request, identity }),
	}
}

/** The refusal of a station start the lot's records and worktree decide: the open edit station first, then files of the station's kind changed since the last end; undefined when none. */
function startRefusalOf(params: {
	lotFolder: string
	input: LotStateInput
	station: string
}): string[] | undefined {
	const { lotFolder, input, station } = params
	const running = openEditLine({
		lotFolder,
		input,
		template: RUNNING_EDIT_REFUSAL,
		verb: STATION_VERB,
	})
	if (running !== undefined) return [running]
	return stationKindRefusal({ identity: input.identity, station, lotFolder, verb: STATION_VERB })
}

/**
 * The state an end carries (D29): the git tree of the lot identity's worktree, the tree the station hands over, and
 * its hash; with them the ledger's entry count and the fingerprint of its last entry (FRZ-W), the prefix a later end
 * reads the freeze as of. None at a start, for a lot with no worktree, or when the worktree cannot be read (the end is
 * recorded all the same); no ledger fields when the ledger cannot be read.
 */
function stateOf(params: { request: StationRequest; identity: LotIdentity }): {
	stateHash?: string
	stateTree?: string
	ledgerEntries?: number
	ledgerTail?: string
} {
	const { worktree } = params.identity
	if (params.request.phase !== 'end' || worktree === null) return {}
	try {
		const stateTree = computeStateTree(worktree)
		return { stateHash: hashStateTree(stateTree), stateTree, ...ledgerRecordOf({ worktree }) }
	} catch {
		return {}
	}
}

/** The count of the worktree ledger's entries and the hash of the last one's compact text (none at 0); none when the ledger cannot be read. */
function ledgerRecordOf(params: { worktree: string }): {
	ledgerEntries?: number
	ledgerTail?: string
} {
	const ledger = readLedger(params.worktree)
	if ('failure' in ledger) return {}
	const count = ledger.entries.length
	return {
		ledgerEntries: count,
		...(count > 0 && { ledgerTail: hashText(JSON.stringify(ledger.entries[count - 1])) }),
	}
}

/**
 * The call decided against the events already written: a repeated `--event` answers the first event, whatever the
 * lot's state now (or is refused when its fields or its `--run` differ); a start is refused on a closed lot, else
 * writes a new run; an end pairs with its start, or is a retry, or is recorded alone.
 */
function decide(call: StationCall): StationDecision {
	const { request, identity, state, event, events } = call
	if (request.hostEvent !== null) {
		const first = events.find(function sameHostEvent(each) {
			return each.hostEvent === request.hostEvent
		})
		if (first !== undefined) {
			if (
				!sameCompleted({ first, second: event, starts: startsOf({ events }) }) ||
				(request.run !== undefined && request.run !== runOf(first))
			)
				return {
					refusal: [
						fillMessage({
							template: STATION_REFUSALS.eventAlready,
							values: { verb: STATION_VERB, event: request.hostEvent, id: first.id },
						}),
					],
				}
			return { outcome: outcomeOf({ call, recorded: 'already', run: runOf(first) }) }
		}
	}
	if (request.phase === 'start') {
		if (STATION_START_REFUSED_STATES.includes(state))
			return {
				refusal: [
					fillMessage({
						template: STATION_REFUSALS.closedLot,
						values: { verb: STATION_VERB, lot: identity.name, state },
					}),
				],
			}
		const write = { ...event, run: event.id }
		return { write: orderedOf(write), outcome: outcomeOf({ call, recorded: 'new', run: event.id }) }
	}
	if (request.run !== undefined) return endOfRun({ call, run: request.run })
	return endWithoutRun(call)
}

/**
 * An end naming its run: refused when no station start of the lot has that run (the first start `pairRuns` pairs to it),
 * or when its station, step, round or attempt
 * differs from that start's; a second end of the run is `already` when its host-given fields are the first end's,
 * refused otherwise.
 */
function endOfRun(params: { call: StationCall; run: string }): StationDecision {
	const { call, run } = params
	const starts = startsOf({ events: call.events })
	const start = starts.get(run)
	if (start === undefined || start.kind !== 'station.start')
		return {
			refusal: [
				fillMessage({
					template: STATION_REFUSALS.runUnknown,
					values: { verb: STATION_VERB, run, lot: call.identity.name },
				}),
			],
		}
	if (!keyGivenMatches({ start, end: call.event }))
		return {
			refusal: [
				fillMessage({
					template: STATION_REFUSALS.runOtherKey,
					values: { verb: STATION_VERB, run, id: start.id },
				}),
			],
		}
	const firstEnd = call.events.find(function isEndOfRun(each) {
		return each.kind === 'station.end' && each.run === run
	})
	if (firstEnd !== undefined) {
		if (!sameCompleted({ first: firstEnd, second: call.event, starts }))
			return {
				refusal: [
					fillMessage({
						template: STATION_REFUSALS.endAlready,
						values: { verb: STATION_VERB, run, id: firstEnd.id },
					}),
				],
			}
		return { outcome: outcomeOf({ call, recorded: 'already', run }) }
	}
	return {
		write: orderedOf({ ...withStartKey({ end: call.event, start }), run }),
		outcome: outcomeOf({ call, recorded: 'new', run }),
	}
}

/**
 * An end without `--run`: the one open start of its station whose step, round and attempt are those the end gives
 * (a field the end leaves out matches any); several are refused; with
 * none, a retry of the last end of that key when it carries a cost field and the same host-given fields, else an
 * end recorded alone (`run` its own id, `started: null`).
 */
function endWithoutRun(call: StationCall): StationDecision {
	const { event, events } = call
	const { runs } = pairRuns({ events })
	const starts = startsByRun({ runs })
	const open = runs
		.filter(function isOpenStartOfKey(run) {
			return (
				run.start !== undefined &&
				run.end === undefined &&
				keyGivenMatches({ start: run.start, end: event })
			)
		})
		.map(function startId(run) {
			return run.run
		})
	if (open.length > 1)
		return {
			refusal: [
				fillMessage({
					template: STATION_REFUSALS.severalOpen,
					values: {
						verb: STATION_VERB,
						count: String(open.length),
						station: String(event.station),
					},
				}),
				...open.map(function runLine(run) {
					return `  ${run}`
				}),
			],
		}
	if (open.length === 1) {
		const start = starts.get(open[0])
		return {
			write: orderedOf({ ...withStartKey({ end: event, start }), run: open[0] }),
			outcome: outcomeOf({ call, recorded: 'new', run: open[0] }),
		}
	}
	const last = retryOf({ call, starts })
	if (last !== undefined)
		return { outcome: outcomeOf({ call, recorded: 'already', run: runOf(last) }) }
	return {
		write: orderedOf({ ...event, run: event.id, started: null }),
		outcome: { ...outcomeOf({ call, recorded: 'new', run: event.id }), alone: true },
	}
}

/**
 * The end an end without a start repeats: the last end of its station that agrees with it once both are completed
 * from that end's own start (an end recorded alone has no start: it agrees strictly), when it carries a cost field and
 * the host-given fields of the two completed ends are equal; undefined otherwise.
 */
function retryOf(params: {
	call: StationCall
	starts: Map<string, LotEvent>
}): LotEvent | undefined {
	const { call, starts } = params
	const last = [...call.events].reverse().find(function agreesWithEnd(each) {
		return (
			each.kind === 'station.end' &&
			sameKey(...completedPair({ first: each, second: call.event, starts }))
		)
	})
	if (last === undefined || !carriesCost(last)) return undefined
	return sameCompleted({ first: last, second: call.event, starts }) ? last : undefined
}

/** The two events completed from the start of the first one's run (a start, or an end recorded alone, stays as it is). */
function completedPair(params: {
	first: LotEvent
	second: LotEvent
	starts: Map<string, LotEvent>
}): [LotEvent, LotEvent] {
	const { first, second, starts } = params
	const start = first.kind === 'station.end' ? starts.get(runOf(first)) : undefined
	return [withStartKey({ end: first, start }), withStartKey({ end: second, start })]
}

/** True when the host-given fields of the two events are equal once both are completed from the first one's start. */
function sameCompleted(params: {
	first: LotEvent
	second: LotEvent
	starts: Map<string, LotEvent>
}): boolean {
	const [first, second] = completedPair(params)
	return isDeepStrictEqual(hostGivenOf(first), hostGivenOf(second))
}

/** The event with `run` right after the envelope (the order a reader sees first). */
function orderedOf(event: LotEvent): LotEvent {
	const { run, ...rest } = event
	const ordered: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(rest)) {
		ordered[key] = value
		if (key === 'hostEvent') ordered.run = run
	}
	return ordered as LotEvent
}

/** The outcome of a call: what was recorded, the run, and the end command after a start. */
function outcomeOf(params: {
	call: StationCall
	recorded: 'new' | 'already'
	run: string
}): StationOutcome {
	const { call, recorded, run } = params
	const next =
		call.request.phase === 'start'
			? fillMessage({
					template: STATION_NEXT_COMMANDS.end,
					values: { name: call.identity.name, station: call.request.station, run },
				}) + verdictOptionOf({ station: call.request.station })
			: null
	return { recorded, run, next, alone: false }
}

/** Exit 0: `{ recorded, run, next }` under `--json`, else the lines saying it. */
function answerOf(params: {
	outcome: StationOutcome
	request: StationRequest
	identity: LotIdentity
	json: boolean
	/** The `!` line of a `review.jsonl` that could not be written after a review station's end. */
	warning: string | undefined
	/** What the end leaves open (R2); undefined for a start or when no edit station stays open. */
	open: OpenEditNote | undefined
	/** The reopen's lines: those of its queue step, and whether the lot was reopened already. */
	reopen: { notes: string[]; already: boolean }
}): CommandResult {
	const { outcome, request, warning, open } = params
	if (params.json) {
		const { recorded, run, next } = outcome
		return {
			exitCode: 0,
			output: jsonOf(
				{
					recorded,
					run,
					next,
					...(outcome.reopened !== undefined && { reopened: outcome.reopened }),
					...(warning !== undefined && { warning }),
					...(open?.open !== undefined && { open: open.open }),
					...(open?.unread === true && { openWarning: open.line }),
				},
				2,
			),
		}
	}
	const values = {
		verb: STATION_VERB,
		lot: params.identity.name,
		station: request.station,
		phase: request.phase,
		run: outcome.run,
	}
	const lines =
		outcome.recorded === 'already'
			? [fillMessage({ template: STATION_LINES.already, values })]
			: [
					fillMessage({
						template: request.phase === 'start' ? STATION_LINES.started : STATION_LINES.ended,
						values,
					}) + (outcome.alone ? STATION_LINES.alone : ''),
				]
	lines.push(...reopenLinesOf({ outcome, identity: params.identity, reopen: params.reopen }))
	if (outcome.next !== null) lines.push(`next: ${outcome.next}`)
	if (open !== undefined) lines.push(open.line)
	if (warning !== undefined) lines.push(warning)
	return { exitCode: 0, output: textOf(lines) }
}

/** The lines a reopen adds to a start's answer: its queue step's, then the reopened (or already reopened) line. */
function reopenLinesOf(params: {
	outcome: StationOutcome
	identity: LotIdentity
	reopen: { notes: string[]; already: boolean }
}): string[] {
	const { reopened } = params.outcome
	if (reopened === undefined) return []
	const values = {
		lot: params.identity.name,
		number: String(reopened.number),
		head: reopened.head.slice(0, SHORT_SHA_LENGTH),
		round: String(reopened.round),
	}
	const template = params.reopen.already ? REOPEN_LINES.already : REOPEN_LINES.reopened
	return [...params.reopen.notes, fillMessage({ template, values })]
}

/** The fields the host gave: every field but the envelope, the run and `started`; a skill as its name and how. */
function hostGivenOf(event: LotEvent): Record<string, unknown> {
	const given: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(event))
		if (!NOT_HOST_GIVEN_FIELDS.includes(key)) given[key] = value
	// the hash is the cli's reading of the skill file, never the host's: a changed file is the same skill given
	if (Array.isArray(given.skills))
		given.skills = (given.skills as NamedSkill[]).map(function nameAndHow(skill) {
			return { name: skill.name, how: skill.how }
		})
	return given
}

/** True when both events name the same station, step, round and attempt. */
function sameKey(first: LotEvent, second: LotEvent): boolean {
	return STATION_PAIRING_FIELDS.every(function sameField(field) {
		return first[field] === second[field]
	})
}

/**
 * True when every pairing field the end gives (station always; step, round, attempt when given) is its start's: an
 * end naming its run need not say the key again, but never says another.
 */
function keyGivenMatches(params: { start: LotEvent; end: LotEvent }): boolean {
	const { start, end } = params
	return STATION_PAIRING_FIELDS.every(function sameWhenGiven(field) {
		return end[field] === undefined || end[field] === start[field]
	})
}

/** True when the event carries one cost field at least. */
function carriesCost(event: LotEvent): boolean {
	return STATION_COST_FIELDS.some(function holdsField(field) {
		return event[field] !== undefined
	})
}

/** The run of an event: its `run`, else its own id. */
function runOf(event: LotEvent): string {
	return typeof event.run === 'string' ? event.run : event.id
}

/**
 * A skill's hash: the sha256 of the path given, or of `<repository>/<folder>/<name>/SKILL.md` for the first synced
 * skill folder holding it; null when the cli cannot read it.
 */
function skillHashOf(params: { name: string; cwd: string; repository: string }): string | null {
	const { name } = params
	if (isPathArgument(name)) return hashOrNull(resolve(params.cwd, name))
	if (!SKILL_NAME_PATTERN.test(name)) return null
	for (const folder of Object.values(AGENT_SKILL_FOLDERS)) {
		const hash = hashOrNull(join(params.repository, folder, name, SKILL_FILE_NAME))
		if (hash !== null) return hash
	}
	return null
}

/** The sha256 of a file, null when it does not read. */
function hashOrNull(path: string): string | null {
	try {
		return hashFile(path)
	} catch {
		return null
	}
}
