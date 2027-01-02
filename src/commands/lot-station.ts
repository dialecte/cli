/**
 * `dialecte lot station <id> start|end <station> ... | --from <file.json> [--json]` (33L0 sections 3, 4 "Station
 * events", 5, 12): records one station event in the lot's `events.jsonl`. A call reads the lot, decides and appends
 * inside one hold of the lot's station lock, so two racing calls never decide from the same records.
 */
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { verbPlaceOf } from '../lib/cli-floor/verb-places.ts'
import { EVENT_LINE_LIMIT } from '../lib/events/events.constants.ts'
import { startsOf, withStartKey } from '../lib/events/paired-key.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { runnerAttestationFaults, runnerRecordOf } from '../lib/events/runner-attestation.ts'
import { ORDERED_FIELD, UNCHECKED_FIELD } from '../lib/events/station-event.constants.ts'
import { readStationRequest } from '../lib/events/station-event.ts'
import { isJudging, isOwnWordVerdict, verdictOptionOf } from '../lib/events/station-words.ts'
import { worktreeCliOf } from '../lib/events/worktree-cli.ts'
import {
	eventLineOf,
	makeEnvelope,
	overLimitMessage,
	writeEvent,
} from '../lib/events/write-event.ts'
import { findPackageFolder } from '../lib/find-package-folder.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { computeStateTree, hashStateTree } from '../lib/gate-records/state-hash.ts'
import { isPathArgument } from '../lib/handover/handover-store-read.ts'
import { hashFile } from '../lib/handover/write-handover.ts'
import { createHost } from '../lib/host/select-host.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { ownCliCommand } from '../lib/own-cli-command.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { ownProcessStartTime } from '../lib/process-start-time.ts'
import { readCliVersion } from '../lib/read-cli-version.ts'
import { ownChangeOf } from '../lib/review-rounds/own-change.ts'
import { REVIEW_STATIONS } from '../lib/review-rounds/review-record.constants.ts'
import { refreshReviewRecord } from '../lib/review-rounds/review-record.ts'
import { STATION_VERB } from '../lib/review-rounds/review-rounds.constants.ts'
import { isRoundStation, roundRefusal } from '../lib/review-rounds/round-cap.ts'
import { HANDOFF_LINES } from '../lib/session/lot-handoff.constants.ts'
import { handoffStreamFaultOf, recordHandoff } from '../lib/session/lot-handoff.ts'
import { SETTINGS_PIN_TEXTS } from '../lib/settings-pin/settings-pin.constants.ts'
import { settingsPinOf } from '../lib/settings-pin/settings-pin.ts'
import {
	appendSettingsRecords,
	personalRecordsFileOf,
	pinnedPolicyOf,
	readSettingsRecords,
	repositoryFileOf,
} from '../lib/settings-pin/settings-record.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { skillsStartCheckOf } from '../lib/skills/skill-faults.ts'
import { SKILL_NAME_PATTERN } from '../lib/skills/skill-file.constants.ts'
import { AGENT_SKILL_FOLDERS } from '../lib/skills/sync-skills.constants.ts'
import { FROZEN_EDIT_LINES } from '../lib/store/frozen-edit-refusal.constants.ts'
import { frozenEditRefusal } from '../lib/store/frozen-edit-refusal.ts'
import { judgedKeyOf } from '../lib/store/judged-key.ts'
import { heldTreeOf } from '../lib/store/last-end.ts'
import { lotFailureExit, lotRefusalExit, lotUsageExit } from '../lib/store/lot-exits.ts'
import {
	commonFolderOfLotFolder,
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
import { STATION_CHECK_LINES } from '../lib/store/station-check.constants.ts'
import { stationCheckOf, unreadRefusalLines } from '../lib/store/station-check.ts'
import { REASONS_SEPARATOR, STATION_ISSUES_LINES } from '../lib/store/station-issues.constants.ts'
import { stationIssuesCheck, treeDiffOf } from '../lib/store/station-issues.ts'
import { stationKindRefusal } from '../lib/store/station-kind-refusal.ts'
import { underStationLock } from '../lib/store/station-lock.ts'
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
	STATION_CONTENT_LINES,
	STATION_LINES,
	STATION_REFUSALS,
	STATION_SETTINGS_REFUSALS,
	STATION_SKILLS_SYNC,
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
import type { OwnChange } from '../lib/review-rounds/own-change.types.ts'
import type { HandoffOutcome } from '../lib/session/lot-handoff.constants.ts'
import type { StationSettings } from '../lib/settings-pin/settings-pin.types.ts'
import type { SkillsStartCheck } from '../lib/skills/skill-faults.types.ts'
import type { UnreadStationLinesParams } from '../lib/store/object-route.types.ts'
import type { ReopenDecision } from '../lib/store/reopen-decision.types.ts'
import type { ReopenedLanding } from '../lib/store/reopen-lot.types.ts'
import type { StationCheck } from '../lib/store/station-check.types.ts'
import type { LotIdentity, LotStateInput, TransitionDraft } from '../lib/store/store.types.ts'
import type {
	EndChecks,
	EndContent,
	LotStationParams,
	OpenEditNote,
	StationCall,
	StationDecision,
	StationOutcome,
	StationState,
	Unchecked,
	UncheckedNote,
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
	const file = join(lotFolder, STORE_FILES.events)
	const held = underStationLock({
		lotFolder,
		work: function decideAndAppend() {
			return recordStationEvent({ request, lotFolder, file, params, json })
		},
	})
	if ('refused' in held) return lotFailureExit({ lines: [held.refused], json })
	if ('failed' in held) return writeFailedExit({ file, error: held.failed, json })
	const recorded = held.value
	if ('exit' in recorded) return recorded.exit
	return answerAfterWrite({ ...recorded, request, lotFolder, json })
}

/**
 * What runs inside the station lock: the lot read, the call decided and checked, its writes, then what an end leaves
 * open; the exit of a refusal or a failure, else what the answer says. A read the checks cannot make refuses the call,
 * nothing written.
 */
function recordStationEvent(args: {
	request: StationRequest
	lotFolder: string
	file: string
	params: LotStationParams
	json: boolean
}):
	| { exit: CommandResult }
	| {
			outcome: StationOutcome
			identity: LotIdentity
			open: OpenEditNote | undefined
			reopen: { notes: string[]; already: boolean }
			unchecked: Unchecked | undefined
			uncheckedLines: string[]
	  } {
	const { request, lotFolder, file, params, json } = args
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (!input) return { exit: lotRefusalExit({ lines: [noLotRefusal(request.id)], json }) }
	const { identity } = input
	const unfit = handoffRefusalOf({ request, identity, json })
	if (unfit !== undefined) return { exit: unfit }
	const { state } = lotState(input)
	const decided = startDecisionOf({ request, identity, state, lotFolder, file, params, json })
	if ('exit' in decided) return decided
	const { decision } = decided
	const started = startChecksOf({
		request,
		input,
		lotFolder,
		decision,
		json,
		runner: params.runner,
	})
	if ('exit' in started) return started
	const { reopen } = started
	try {
		const ended = endChecksOf({
			request,
			input,
			lotFolder,
			decision,
			json,
			runner: params.runner,
		})
		if ('exit' in ended) return ended
		const unchecked = started.unchecked ?? ended.unchecked
		const uncheckedLines = [
			...(unchecked?.lines ?? []),
			...(ended.contentLine === undefined ? [] : [ended.contentLine]),
		]
		let reopenNotes: string[] = []
		let outcome = decision.outcome
		const write =
			'write' in decision
				? { ...decision.write, ...stampOf({ started, ended, unchecked }) }
				: undefined
		// before the hand-off's record: an end whose event is refused leaves none
		const over = write && overLimitExit({ event: write, json })
		if (over !== undefined) return { exit: over }
		const handed = handoffStep({
			request,
			identity,
			lotFolder,
			ended: write === undefined,
			now: params.now,
			json,
		})
		if ('exit' in handed) return handed
		if (handed.outcome !== undefined) outcome = { ...outcome, handoff: handed.outcome }
		if (write !== undefined) {
			const written = writeStation({
				decision: { write },
				reopen,
				settings: started.settings,
				input,
				lotFolder,
				file,
				host: params.host,
				json,
			})
			if ('exit' in written) return written
			reopenNotes = written.notes
			if (written.reopened !== undefined) outcome = { ...outcome, reopened: written.reopened }
		}
		if (reopen.kind === 'already') outcome = { ...outcome, reopened: alreadyReopenedOf({ input }) }
		const open =
			'write' in decision && decision.write.kind === 'station.end'
				? openEditAfterEnd({ lotFolder, input, identity })
				: undefined
		return {
			outcome,
			identity,
			open,
			reopen: { notes: reopenNotes, already: reopen.kind === 'already' },
			unchecked,
			uncheckedLines,
		}
	} catch (error) {
		return { exit: writeFailedExit({ file, error, json }) }
	}
}

/** The fields the checks of a call add to the event it writes. */
function stampOf(params: {
	started: { ordered: boolean; runner?: RunnerRecord; state?: StationState }
	ended: EndChecks
	unchecked: Unchecked | undefined
}): Partial<LotEvent> {
	const { started, ended, unchecked } = params
	const runner = started.runner ?? ended.runner
	return {
		...(started.ordered && { [ORDERED_FIELD]: true }),
		...(runner && { runner }),
		...started.state,
		...ended.state,
		...(unchecked !== undefined && { [UNCHECKED_FIELD]: unchecked.reason }),
	}
}

/** What runs before the start checks: the events read, the round refusal, then the decision; or the exit of a refusal. */
function startDecisionOf(args: {
	request: StationRequest
	identity: LotIdentity
	state: StationCall['state']
	lotFolder: string
	file: string
	params: LotStationParams
	json: boolean
}): { decision: Exclude<StationDecision, { refusal: string[] }> } | { exit: CommandResult } {
	const { request, identity, state, lotFolder, file, params, json } = args
	try {
		const events = needsEvents(request) ? readEvents({ file }).events : []
		const roundLine = startRoundRefusal({ request, lotFolder, events })
		if (roundLine !== undefined) return { exit: lotRefusalExit({ lines: [roundLine], json }) }
		const decision = decide({
			request,
			identity,
			state,
			event: eventOf({ request, identity, cwd: params.cwd, now: params.now }),
			events,
		})
		if ('refusal' in decision) return { exit: lotRefusalExit({ lines: decision.refusal, json }) }
		return { decision }
	} catch (error) {
		return { exit: writeFailedExit({ file, error, json }) }
	}
}

/** The exit of a station call whose event could not be written: the error's message in the cli's line. */
function writeFailedExit(params: { file: string; error: unknown; json: boolean }): CommandResult {
	const { file, error, json } = params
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

/** The answer once the writes are done and the station lock is free: a review end's record refreshed (a retried end heals one a crash left behind), then the lines. */
function answerAfterWrite(params: {
	outcome: StationOutcome
	request: StationRequest
	identity: LotIdentity
	lotFolder: string
	json: boolean
	open: OpenEditNote | undefined
	reopen: { notes: string[]; already: boolean }
	unchecked: Unchecked | undefined
	uncheckedLines: string[]
}): CommandResult {
	const { request, lotFolder } = params
	const warning = isReviewEnd(request) ? refreshReviewRecord({ folder: lotFolder }) : undefined
	return answerOf({
		outcome: params.outcome,
		request,
		identity: params.identity,
		json: params.json,
		warning,
		open: params.open,
		reopen: params.reopen,
		unchecked: params.unchecked,
		uncheckedLines: params.uncheckedLines,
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
 * A lot that takes no hand-off refuses the option before anything is decided: a simulated one (the record would be in
 * the real repository) and one whose id cannot name a stream. A git that cannot say is a failure.
 */
function handoffRefusalOf(params: {
	request: StationRequest
	identity: LotIdentity
	json: boolean
}): CommandResult | undefined {
	const { request, identity, json } = params
	if (request.handoff === undefined) return undefined
	if (identity.simulated) return lotRefusalExit({ lines: [HANDOFF_LINES.simulated], json })
	const fault = handoffStreamFaultOf({ root: identity.repository, lot: identity.name })
	if (fault === undefined) return undefined
	return fault.unnameable
		? lotRefusalExit({ lines: [HANDOFF_LINES.unnameable], json })
		: lotFailureExit({ lines: [fault.why], json })
}

/** The record of an end's hand-off, after every check of the end and before its event; nothing without one. */
function handoffStep(params: {
	request: StationRequest
	identity: LotIdentity
	lotFolder: string
	/** True when the call writes no event: the run is ended already. */
	ended: boolean
	now: Date | undefined
	json: boolean
}): { exit: CommandResult } | { outcome?: HandoffOutcome } {
	const { request, identity, lotFolder, ended, now, json } = params
	if (request.handoff === undefined) return {}
	const recorded = recordHandoff({
		root: identity.repository,
		lotFolder,
		lot: identity.name,
		station: request.station,
		run: request.run,
		note: request.handoff,
		ended,
		now,
	})
	if ('refused' in recorded) return { exit: lotRefusalExit({ lines: recorded.refused, json }) }
	if ('failed' in recorded) return { exit: lotFailureExit({ lines: [recorded.failed], json }) }
	return recorded
}

/** The exit of an event over the line limit; nothing for one within it. */
function overLimitExit(params: { event: LotEvent; json: boolean }): CommandResult | undefined {
	const bytes = eventLineOf({ event: params.event }).length
	if (bytes <= EVENT_LINE_LIMIT) return undefined
	return lotRefusalExit({
		lines: [
			fillMessage({
				template: STATION_REFUSALS.overLimit,
				values: {
					verb: STATION_VERB,
					message: overLimitMessage({ bytes, limit: EVENT_LINE_LIMIT }),
				},
			}),
		],
		json: params.json,
	})
}

/**
 * The writes of a decided call, in order: the reopen's queue step and transition, the settings lines of a start, then
 * the event. The exit of a refusal or a failure, else the reopen's lines and the landing it supersedes. A failed event
 * after a reopen transition says so: the retry finds the lot reopened.
 */
function writeStation(params: {
	decision: { write: LotEvent }
	reopen: ReopenDecision
	settings: StationSettings | undefined
	input: LotStateInput
	lotFolder: string
	file: string
	host: HostAdapter | undefined
	json: boolean
}): { exit: CommandResult } | { notes: string[]; reopened: StationOutcome['reopened'] } {
	const { decision, reopen, file, json } = params
	let stepped: { notes: string[] } = { notes: [] }
	if (reopen.kind === 'reopen') {
		const result = reopenStep({ ...params, reopen })
		if ('exit' in result) return result
		stepped = result
	}
	try {
		appendRunRecords({ ...params, event: decision.write })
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
 * then the reopen decision, then the running edit station and the changed-files refusal, then the walk's order (NXT-1
 * D1) for a start that reopens nothing; the refusal's exit, else the reopen decision, whether the order check accepted
 * the start (its event then carries the `ordered` mark), the attestation and the tree state the event carries and, when
 * the changed files could not be checked, why; and, read last, the settings of the worktree against the lot's pin. A
 * read that fails anywhere in it refuses the start, naming the read and the route.
 */
function startChecksOf(params: {
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	decision: StationDecision
	json: boolean
	runner?: RunnerAttestation
}):
	| { exit: CommandResult }
	| {
			reopen: ReopenDecision
			ordered: boolean
			runner?: RunnerRecord
			state?: StationState
			unchecked?: Unchecked
			settings?: StationSettings
	  } {
	const { request, input, lotFolder, decision, json } = params
	if (!('write' in decision) || decision.write.kind !== 'station.start')
		return { reopen: { kind: 'none' }, ordered: false }
	const event = decision.write
	const checked = stationCheckOf({
		make: function checkStart() {
			const attested = attestedOf({ ...params, event })
			if ('exit' in attested) return attested
			const { runner } = attested
			const steps = readBriefStepCount({ lotFolder })
			const reopen = reopenOf({ request, input, lotFolder, steps, at: event.at })
			if (reopen.kind === 'refused') return { exit: lotRefusalExit({ lines: reopen.lines, json }) }
			const check = startRefusalOf({ lotFolder, input, station: request.station })
			if (check.kind === 'edited' || check.kind === 'unread')
				return { exit: lotRefusalExit({ lines: check.lines, json }) }
			const ordered = reopen.kind === 'none'
			const orderLine = ordered ? orderRefusalOf({ request, input, lotFolder, steps }) : undefined
			if (orderLine !== undefined) return { exit: lotRefusalExit({ lines: [orderLine], json }) }
			const skills = skillsStartCheckOf({
				worktree: input.identity.worktree,
				env: process.env,
				runningPackage: findPackageFolder(),
			})
			if (skills.kind === 'out-of-sync')
				return { exit: lotRefusalExit({ lines: [skillsRefusalLineOf(skills)], json }) }
			const unchecked = startUncheckedOf({ tree: check, skills })
			// read last: the other checks name their own failed reads first
			const tree = treeStateOf({ worktree: input.identity.worktree })
			// a review reads one content, and a reopen opens a round of review: their starts record it
			const reads = !ordered || isJudging({ station: request.station })
			const content = reads ? contentOf({ worktree: input.identity.worktree, state: tree }) : {}
			const pinned = stationSettingsOf({ identity: input.identity, lotFolder })
			if ('lines' in pinned) return { exit: lotRefusalExit({ lines: pinned.lines, json }) }
			const { settings } = pinned
			return { reopen, ordered, runner, state: { ...tree, ...content }, unchecked, settings }
		},
		unreadLinesOf: (problem) =>
			unreadStartLines({
				problem,
				station: request.station,
				lot: input.identity.name,
				lotFolder,
				root: input.identity.worktree,
			}),
	})
	return 'kind' in checked ? { exit: lotRefusalExit({ lines: checked.lines, json }) } : checked
}

/**
 * The settings of the lot's worktree as a start records them, or the lines that refuse it. Nothing is read for a
 * simulated lot or without the worktree. A record deleted whole pins again, unless the personal one shows the lot
 * was pinned.
 */
function stationSettingsOf(params: {
	identity: LotIdentity
	lotFolder: string
}): { settings?: StationSettings } | { lines: string[] } {
	const { identity, lotFolder } = params
	const { worktree, name: lot, simulated } = identity
	if (simulated || worktree === null || !existsSync(worktree)) return {}
	function refusalOf({ template, problem = '' }: { template: string; problem?: string }) {
		return { lines: [fillMessage({ template, values: { verb: STATION_VERB, lot, problem } })] }
	}
	const pin = settingsPinOf({ root: worktree })
	if ('refused' in pin)
		return refusalOf({ template: STATION_SETTINGS_REFUSALS.refused, problem: pin.refused })
	const read = readSettingsRecords({ lotFolder })
	if ('refused' in read) {
		const { noPin, unreadable } = STATION_SETTINGS_REFUSALS
		return refusalOf({
			template: read.kind === 'no-pin' ? noPin : unreadable,
			problem: read.refused,
		})
	}
	const pinned = pinnedPolicyOf(read)
	if (pinned === undefined) {
		const commonFolder = commonFolderOfLotFolder(lotFolder)
		if (existsSync(personalRecordsFileOf({ commonFolder, lot }))) {
			const values = { file: repositoryFileOf({ lotFolder }) }
			const problem = fillMessage({ template: SETTINGS_PIN_TEXTS.noPin, values })
			return refusalOf({ template: STATION_SETTINGS_REFUSALS.noPin, problem })
		}
	} else if (pinned.policy !== pin.repository.policy)
		return refusalOf({ template: STATION_SETTINGS_REFUSALS.policyChanged })
	return { settings: { pin, unpinned: pinned === undefined } }
}

/** The run lines of a start in the two settings records, after its pin when the lot has none; nothing for an end. */
function appendRunRecords(params: {
	settings: StationSettings | undefined
	event: LotEvent
	input: LotStateInput
	lotFolder: string
}): void {
	const { settings, event, input, lotFolder } = params
	if (settings === undefined) return
	const record = {
		lotFolder,
		lot: input.identity.name,
		commonFolder: commonFolderOfLotFolder(lotFolder),
		at: event.at,
		pin: settings.pin,
	}
	if (settings.unpinned) appendSettingsRecords({ ...record, entry: { op: 'pin' } })
	appendSettingsRecords({ ...record, entry: { op: 'run', run: String(event.run) } })
}

/** The refusal of a start whose worktree skills a sync would change, with that sync. */
function skillsRefusalLineOf(check: Extract<SkillsStartCheck, { kind: 'out-of-sync' }>): string {
	const [, entry] = ownCliCommand()
	return fillMessage({
		template: STATION_REFUSALS.skills,
		values: {
			verb: STATION_VERB,
			worktree: check.worktree,
			faults: check.faults,
			folder: shellWord(check.worktree),
			syncs: check.syncs
				.map((sync) =>
					fillMessage({
						template: STATION_SKILLS_SYNC,
						values: { cli: shellWord(entry), ...sync },
					}),
				)
				.join(' && '),
		},
	})
}

/** What a start could not check: the tree state, then the skills. */
function startUncheckedOf(params: {
	tree: StationCheck
	skills: SkillsStartCheck
}): Unchecked | undefined {
	const { tree, skills } = params
	const notes: UncheckedNote[] = []
	if (tree.kind === 'unchecked')
		notes.push(
			uncheckedNoteOf({ template: STATION_CHECK_LINES.uncheckedTree, reason: tree.reason }),
		)
	if (skills.kind === 'unjudged')
		notes.push(
			uncheckedNoteOf({
				template: STATION_CHECK_LINES.uncheckedSkills,
				reason: skills.reason,
				values: { worktree: skills.worktree },
			}),
		)
	return uncheckedOf(notes)
}

/** The refusal of a start whose checks could not read what they need: the read and the route. */
function unreadStartLines(params: UnreadStationLinesParams): string[] {
	const { problem, lotFolder, root } = params
	const head = fillMessage({
		template: STATION_CHECK_LINES.unreadStart,
		values: { verb: STATION_VERB, station: params.station, lot: params.lot, problem },
	})
	return unreadRefusalLines({
		head,
		route: STATION_CHECK_LINES.routeStart,
		problem,
		lotFolder,
		root,
	})
}

/**
 * What an end that writes is checked against: the runner's attestation, then the state it hands over, which must read,
 * then the frozen test code (FRZ-W: what changed since the last end, unless a test-writer is running), then what the
 * station may not write (G1-TE2); the refusal's exit, else the attestation and the state the event carries and, when
 * either check could not be made, why.
 */
function endChecksOf(params: {
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	decision: StationDecision
	json: boolean
	runner?: RunnerAttestation
}): { exit: CommandResult } | EndChecks {
	const { decision, request, input, lotFolder, json } = params
	if (!('closes' in decision)) return {}
	const attested = attestedOf({ ...params, event: decision.write, closes: decision.closes })
	if ('exit' in attested) return attested
	const read = stationCheckOf({
		make: () => ({ state: stateOf({ worktree: input.identity.worktree }) }),
		unreadLinesOf: (problem) =>
			unreadStateLines({
				problem,
				station: request.station,
				lot: input.identity.name,
				lotFolder,
				root: input.identity.worktree,
			}),
	})
	if ('kind' in read) return { exit: lotRefusalExit({ lines: read.lines, json }) }
	const checked = endStationChecks({
		request,
		input,
		lotFolder,
		closes: decision.closes,
		toTree: read.state.stateTree,
		json,
	})
	if ('exit' in checked) return checked
	const content = endContentOf({
		request,
		input,
		lotFolder,
		closes: decision.closes,
		state: read.state,
		json,
	})
	if ('exit' in content) return content
	return {
		...attested,
		state: { ...read.state, ...content.fields },
		unchecked: checked.unchecked,
		contentLine: content.line,
	}
}

/**
 * What an end records of the content it hands over, read last. A review's end with a word of its own stands
 * for one content: the exit of a refusal when the change cannot be read or moved since its start.
 */
function endContentOf(params: {
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	closes: LotEvent
	state: StationState
	json: boolean
}): { exit: CommandResult } | EndContent {
	const { request, input, lotFolder, closes, state, json } = params
	const { station } = request
	const { worktree } = input.identity
	const { stateTree } = state
	if (worktree === null || stateTree === undefined) return {}
	const judging = isJudging({ station })
	const binding = judging && isOwnWordVerdict({ verdict: request.fields.verdict })
	const values = { verb: STATION_VERB, station, lot: input.identity.name, run: runOf(closes) }
	if (judging && closes.change === undefined)
		return binding
			? { line: fillMessage({ template: STATION_CONTENT_LINES.noStartContent, values }) }
			: {}
	const read = stationCheckOf<{ fields: OwnChange } | { moved: string[] }>({
		make: function readContent() {
			const fields = ownChangeOf({ root: worktree })
			if (!binding || fields.change === closes.change) return { fields }
			const tree = String(closes.stateTree)
			return { moved: movedLines({ root: worktree, tree, toTree: stateTree, values }) }
		},
		unreadLinesOf: (problem) => [problem],
	})
	if ('kind' in read) {
		const problem = read.lines[0]
		if (!binding)
			return {
				line: fillMessage({
					template: STATION_CONTENT_LINES.unread,
					values: { ...values, reason: problem },
				}),
			}
		const lines = unreadStateLines({
			problem,
			station,
			lot: input.identity.name,
			lotFolder,
			root: worktree,
		})
		return { exit: lotRefusalExit({ lines, json }) }
	}
	if ('moved' in read) return { exit: lotRefusalExit({ lines: read.moved, json }) }
	return read
}

/** The refusal of a review whose change moved since its start: the files that differ, none when git lost the start's tree. */
function movedLines(params: {
	root: string
	/** The start's tree. */
	tree: string
	toTree: string
	values: Record<string, string>
}): string[] {
	const { root, tree, toTree } = params
	const values = { ...params.values, tree }
	if ('lost' in heldTreeOf({ root, tree }))
		return [STATION_CONTENT_LINES.movedUnheld, STATION_CONTENT_LINES.movedUnheldRoute].map(
			(template) => fillMessage({ template, values }),
		)
	const files = treeDiffOf({ root, fromTree: tree, toTree }).map((file) =>
		fillMessage({ template: STATION_CONTENT_LINES.movedFile, values: { file } }),
	)
	return [
		fillMessage({ template: STATION_CONTENT_LINES.moved, values }),
		...files,
		fillMessage({ template: STATION_CONTENT_LINES.movedRoute, values }),
	]
}

/** The change and tests fingerprints beside `state`; none where there is no tree to read. Throws when they cannot be read. */
function contentOf(params: { worktree: string | null; state: StationState }): Partial<OwnChange> {
	const { worktree, state } = params
	if (worktree === null || state.stateTree === undefined) return {}
	return ownChangeOf({ root: worktree })
}

/**
 * The frozen test code, then what the station wrote since its start: the refusal's exit, else what neither could settle.
 * Under a frozen refusal the second check adds only the files that one did not name.
 */
function endStationChecks(params: {
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	closes: LotEvent
	/** The tree the end hands over. */
	toTree: string | undefined
	json: boolean
}): { exit: CommandResult } | { unchecked: Unchecked | undefined } {
	const { request, input, lotFolder, closes, toTree, json } = params
	const { station } = request
	const frozen = frozenEditRefusal({
		input,
		lotFolder,
		verb: STATION_VERB,
		moment: 'end',
		station,
	})
	const asked = { input, lotFolder, verb: STATION_VERB, run: runOf(closes), toTree }
	const values = { station, lot: input.identity.name }
	/** The refusal lines of this check, then the line of what it could not settle. */
	function refusedLinesOf(check: StationCheck): string[] {
		if (check.kind === 'unread') return check.lines
		if (check.kind !== 'edited') return []
		if (check.unchecked === undefined) return check.lines
		const note = uncheckedNoteOf({
			template: STATION_ISSUES_LINES.unchecked,
			reason: check.unchecked,
			values,
		})
		return [...check.lines, note.line]
	}
	if (frozen.kind === 'edited' || frozen.kind === 'unread') {
		const added = stationIssuesCheck({ ...asked, named: frozen.lines })
		const lines = [...frozen.lines, ...(added.kind === 'edited' ? refusedLinesOf(added) : [])]
		return { exit: lotRefusalExit({ lines, json }) }
	}
	const own = stationIssuesCheck(asked)
	if (own.kind === 'edited' || own.kind === 'unread')
		return { exit: lotRefusalExit({ lines: refusedLinesOf(own), json }) }
	const notes: UncheckedNote[] = []
	if (frozen.kind === 'unchecked')
		notes.push(
			uncheckedNoteOf({ template: STATION_CHECK_LINES.uncheckedEnd, reason: frozen.reason }),
		)
	if (own.kind === 'unchecked')
		notes.push(
			uncheckedNoteOf({
				template: STATION_ISSUES_LINES.unchecked,
				reason: own.reason,
				values,
			}),
		)
	return { unchecked: uncheckedOf(notes) }
}

/** The printed line of a check that could not be made, with its reason. */
function uncheckedNoteOf(params: {
	template: string
	reason: string
	values?: Record<string, string>
}): UncheckedNote {
	const { template, reason, values } = params
	return {
		line: fillMessage({ template, values: { ...values, verb: STATION_VERB, reason } }),
		reason,
	}
}

/** The lines of every unsettled check and their reasons, each reason once; undefined when all were made. */
function uncheckedOf(notes: readonly UncheckedNote[]): Unchecked | undefined {
	if (notes.length === 0) return undefined
	const reasons = notes.flatMap((note) => note.reason.split(REASONS_SEPARATOR))
	return {
		lines: notes.map((note) => note.line),
		reason: [...new Set(reasons)].join(REASONS_SEPARATOR),
	}
}

/** The refusal of an end that cannot read what it hands over: the read and the route. */
function unreadStateLines(params: UnreadStationLinesParams): string[] {
	const { problem, lotFolder, root } = params
	const head = fillMessage({
		template: STATION_CHECK_LINES.unreadState,
		values: { verb: STATION_VERB, station: params.station, lot: params.lot, problem },
	})
	return unreadRefusalLines({
		head,
		route: FROZEN_EDIT_LINES.unreadRouteEnd,
		problem,
		lotFolder,
		root,
	})
}

/** The attestation a call carries checked (every fault at once), as its event records it; none for a call without one. */
function attestedOf(params: {
	request: StationRequest
	json: boolean
	runner?: RunnerAttestation
	/** The start an end closes (none for a start). */
	closes?: LotEvent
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

/** True when the call must read the events first: an end (the first end of its run) or an `--event` id. */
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
	}
}

/** The check of a station start the lot's records and worktree decide: the open edit station first, then files changed since the last end outside any station. */
function startRefusalOf(params: {
	lotFolder: string
	input: LotStateInput
	station: string
}): StationCheck {
	const { lotFolder, input, station } = params
	const running = openEditLine({
		lotFolder,
		input,
		template: RUNNING_EDIT_REFUSAL,
		verb: STATION_VERB,
	})
	if (running !== undefined) return { kind: 'edited', lines: [running] }
	return stationKindRefusal({ identity: input.identity, station, lotFolder, verb: STATION_VERB })
}

/**
 * The state a station event carries of the lot identity's worktree (D29): its git tree and that tree's hash. None for a
 * lot with no worktree, or whose worktree folder is gone. Throws when the tree cannot be read.
 */
function treeStateOf(params: { worktree: string | null }): StationState {
	const { worktree } = params
	if (worktree === null || !existsSync(worktree)) return {}
	const stateTree = computeStateTree(worktree)
	return { stateHash: hashStateTree(stateTree), stateTree }
}

/**
 * The state an end carries: the tree the station hands over (`treeStateOf`) and, with it, the ledger's entry count and
 * the fingerprint of its last entry (FRZ-W), the prefix a later end reads the freeze as of. Throws when the tree or the
 * ledger cannot be read: an end never writes a point the next check cannot use. A judged key that cannot be read is
 * only left out.
 */
function stateOf(params: { worktree: string | null }): StationState {
	const { worktree } = params
	const state = treeStateOf(params)
	if (worktree === null || state.stateTree === undefined) return state
	const judgedKey = judgedKeyOf({ root: worktree })
	return { ...state, ...ledgerRecordOf({ worktree }), ...(judgedKey && { judgedKey }) }
}

/** The count of the worktree ledger's entries and the hash of the last one's compact text (none at 0); throws when the ledger cannot be read. */
function ledgerRecordOf(params: { worktree: string }): {
	ledgerEntries?: number
	ledgerTail?: string
} {
	const ledger = readLedger(params.worktree)
	if ('failure' in ledger) throw new Error(ledger.failure)
	const count = ledger.entries.length
	return {
		ledgerEntries: count,
		...(count > 0 && { ledgerTail: hashText(JSON.stringify(ledger.entries[count - 1])) }),
	}
}

/**
 * The call decided against the events already written: a repeated `--event` answers the first event, whatever the
 * lot's state now (or is refused when its fields or its `--run` differ); a start is refused on a closed lot, else
 * writes a new run; an end goes to the end of the run it names (`endOfRun`).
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
	return endOfRun({ call, run: request.run })
}

/**
 * An end naming its run: refused when no station start of the lot has that run (the first start `pairRuns` pairs to it)
 * or when that start is of another station; a second end of the run is `already` when its host-given fields are the
 * first end's, refused otherwise. The end takes its start's step, round and attempt.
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
	if (start.station !== call.event.station)
		return {
			refusal: [
				fillMessage({
					template: STATION_REFUSALS.runOtherStation,
					values: { verb: STATION_VERB, run, id: start.id, station: String(start.station) },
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
		closes: start,
	}
}

/** The two events completed from the start of the first one's run (a start, or a legacy end recorded alone, stays as it is). */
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
	return { recorded, run, next }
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
	/** What this start or end could not check. */
	unchecked: Unchecked | undefined
	/** The `!` lines saying it, then the one of an end written without its fingerprints. */
	uncheckedLines: string[]
}): CommandResult {
	const { outcome, request, warning, open, unchecked, uncheckedLines } = params
	if (params.json) {
		const { recorded, run, next } = outcome
		return {
			exitCode: 0,
			output: jsonOf(
				{
					recorded,
					run,
					next,
					...(outcome.handoff !== undefined && { handoff: outcome.handoff }),
					...(outcome.reopened !== undefined && { reopened: outcome.reopened }),
					...(unchecked !== undefined && { unchecked: unchecked.reason }),
					...(uncheckedLines.length > 0 && { uncheckedLines }),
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
					}),
				]
	if (outcome.handoff !== undefined)
		lines.push(fillMessage({ template: HANDOFF_LINES.line, values: { outcome: outcome.handoff } }))
	lines.push(...reopenLinesOf({ outcome, identity: params.identity, reopen: params.reopen }))
	if (outcome.next !== null) lines.push(`next: ${outcome.next}`)
	lines.push(...uncheckedLines)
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
