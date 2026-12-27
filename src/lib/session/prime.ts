import { stationWhatOf } from '../../commands/lot-status.ts'
import { designJsonLine } from '../design/design-line.ts'
import { OPEN_LEDGER_STATES } from '../gate-records/gate-records.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { runningEndCommandOf } from '../store/lot-next.ts'
import { isTerminalState } from '../store/lot-state.ts'
import { NEXT_COMMANDS } from '../store/store.constants.ts'
import { LOCAL_TESTS_LINE } from './local-test-set.constants.ts'
import { HANDOFF_LINES } from './lot-handoff.constants.ts'
import { SESSION_LINE_STATES } from './lot-session.constants.ts'
import { sessionLine } from './lot-session.ts'
import { attemptOf } from './prime-attempt.ts'
import { previousOf } from './prime-previous.ts'
import { PRIME_TEXTS } from './prime.constants.ts'

import type { LotStatusJson } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { Prime } from '../../factory/json-schema/generated/prime.schema.generated.ts'
import type { HandedOver } from './handed-over.types.ts'
import type { PrimeParams } from './prime.types.ts'

/** The brief of a fresh session, composed from what the command read (pure: no read, no clock). */
export function primeOf(params: PrimeParams): Prime {
	const { status, session, records } = params
	return {
		lot: status.lot,
		state: status.state,
		since: status.since,
		effort: status.effort?.level ?? null,
		design: status.design === undefined ? null : designJsonLine(status.design),
		repository: status.repository,
		worktree: status.worktree,
		branch: status.branch,
		base: status.base,
		station: status.station,
		attempt: attemptOf({
			station: status.station,
			running: session.running,
			events: records.events,
		}),
		next: status.next,
		also: status.also,
		questions: status.questions.map(({ id, audience, text }) => ({ id, audience, text })),
		findings: params.findings
			.filter((row) => OPEN_LEDGER_STATES.includes(row.state))
			.map(({ id, round, severity, at, text, state }) => ({
				id,
				round: round ?? null,
				severity,
				at,
				text,
				state,
			})),
		scope: status.scope.effective ?? [],
		previous: previousOf({ records }),
		session,
		handedOver: params.handedOver,
		files: params.files,
		thenLine: thenLineOf({ status, running: session.running }),
		...(params.handoff !== undefined && { handoff: params.handoff }),
		...(params.tests !== undefined && { tests: params.tests }),
	}
}

/** The text form of a prime, in the order of section 5.3.2; a line with nothing to say is left out. The station line is `stationWhatOf` over the status. */
export function primeLines(params: { prime: Prime; status: LotStatusJson }): string[] {
	const { prime, status } = params
	return [
		headLineOf({ prime }),
		fillMessage({
			template: PRIME_TEXTS.worktree,
			values: {
				worktree: prime.worktree ?? PRIME_TEXTS.none,
				branch: prime.branch,
				ref: prime.base.ref,
				commit: prime.base.commit.slice(0, PRIME_TEXTS.hashLength),
			},
		}),
		...stationLinesOf({ prime, status }),
		...handoffLinesOf({ prime }),
		...(prime.next === null
			? []
			: [fillMessage({ template: PRIME_TEXTS.next, values: { next: prime.next } })]),
		...(prime.also.length === 0
			? []
			: [
					fillMessage({
						template: PRIME_TEXTS.also,
						values: { also: prime.also.join(PRIME_TEXTS.alsoSeparator) },
					}),
				]),
		...(prime.tests === undefined
			? []
			: [fillMessage({ template: LOCAL_TESTS_LINE, values: { tests: prime.tests } })]),
		...questionLinesOf({ prime }),
		...findingLinesOf({ prime }),
		...scopeLinesOf({ prime }),
		...previousLinesOf({ prime }),
		...(SESSION_LINE_STATES.includes(prime.state)
			? [sessionLine({ session: prime.session, lot: prime.lot })]
			: []),
		...worktreeWarningOf({ handedOver: prime.handedOver }),
		fillMessage({ template: PRIME_TEXTS.read, values: { parts: readPartsOf({ prime }) } }),
		...(prime.thenLine === null
			? []
			: [fillMessage({ template: PRIME_TEXTS.thenLine, values: { command: prime.thenLine } })]),
	]
}

/** What the session does next: start (D22: the running end command while a station runs); none for a terminal lot. */
function thenLineOf(params: {
	status: LotStatusJson
	running: PrimeParams['session']['running']
}): string | null {
	const { status, running } = params
	if (isTerminalState(status.state)) return null
	if (running !== null)
		return runningEndCommandOf({ name: status.lot, station: running.station, run: running.run })
	return fillMessage({ template: NEXT_COMMANDS.sessionStart, values: { name: status.lot } })
}

function headLineOf(params: { prime: Prime }): string {
	const { prime } = params
	return fillMessage({
		template: PRIME_TEXTS.head,
		values: {
			lot: prime.lot,
			state: prime.state,
			since: prime.since,
			effort: prime.effort ?? PRIME_TEXTS.dash,
			design: prime.design ?? PRIME_TEXTS.designNone,
		},
	})
}

/** The station line and its attempt; none when the walk names no station. */
function stationLinesOf(params: { prime: Prime; status: LotStatusJson }): string[] {
	const { prime, status } = params
	if (prime.station === null || prime.station.kind === 'none') return []
	const what = stationWhatOf({ status, station: prime.station })
	const attempt =
		prime.attempt === null
			? ''
			: fillMessage({ template: PRIME_TEXTS.attempt, values: { attempt: String(prime.attempt) } })
	return [`${fillMessage({ template: PRIME_TEXTS.station, values: { what } })}${attempt}`]
}

function handoffLinesOf(params: { prime: Prime }): string[] {
	const { handoff } = params.prime
	if (handoff === undefined) return []
	if ('unreadable' in handoff)
		return [
			fillMessage({
				template: PRIME_TEXTS.handoffUnreadable,
				values: { why: handoff.unreadable },
			}),
		]
	const { station, at, summary, left, endedSince, newer } = handoff
	return [
		fillMessage({ template: PRIME_TEXTS.handoff, values: { station, at, summary } }),
		...left.map(
			(entry) =>
				fillMessage({ template: PRIME_TEXTS.handoffLeft, values: { text: entry.text } }) +
				(entry.at === undefined
					? ''
					: fillMessage({ template: PRIME_TEXTS.handoffLeftAt, values: { at: entry.at } })),
		),
		...(endedSince === undefined
			? []
			: [
					fillMessage({
						template: PRIME_TEXTS.handoffOlder,
						values: { stations: endedSince.join(PRIME_TEXTS.handoffStationSeparator) },
					}),
				]),
		...(newer
			? [fillMessage({ template: PRIME_TEXTS.handoffNewer, values: { line: HANDOFF_LINES.newer } })]
			: []),
	]
}

function questionLinesOf(params: { prime: Prime }): string[] {
	const { questions } = params.prime
	if (questions.length === 0) return []
	return [
		fillMessage({ template: PRIME_TEXTS.questions, values: { count: String(questions.length) } }),
		...questions.map((question) =>
			fillMessage({ template: PRIME_TEXTS.question, values: question }),
		),
	]
}

function findingLinesOf(params: { prime: Prime }): string[] {
	const { findings } = params.prime
	if (findings.length === 0) return []
	return [
		fillMessage({ template: PRIME_TEXTS.findings, values: { count: String(findings.length) } }),
		...findings.map(
			(finding) =>
				fillMessage({
					template: PRIME_TEXTS.finding,
					values: {
						id: finding.id,
						round: finding.round === null ? PRIME_TEXTS.dash : String(finding.round),
						severity: finding.severity,
						at: finding.at,
						text: finding.text,
					},
				}) +
				(finding.state === PRIME_TEXTS.stateOpen
					? ''
					: fillMessage({ template: PRIME_TEXTS.findingState, values: { state: finding.state } })),
		),
	]
}

function scopeLinesOf(params: { prime: Prime }): string[] {
	const { scope } = params.prime
	if (scope.length === 0) return []
	return [
		fillMessage({ template: PRIME_TEXTS.scope, values: { count: String(scope.length) } }),
		...scope.map((entry) => fillMessage({ template: PRIME_TEXTS.scopeEntry, values: { entry } })),
	]
}

function previousLinesOf(params: { prime: Prime }): string[] {
	const { entries, from } = params.prime.previous
	if (entries.length === 0) return []
	return [
		fillMessage({
			template: PRIME_TEXTS.previous,
			values: { from: from ?? PRIME_TEXTS.previousStart },
		}),
		...entries.map((entry) => fillMessage({ template: PRIME_TEXTS.previousEntry, values: entry })),
	]
}

/** The `!` line of a worktree the previous attempt left partial, or one that could not be read; none when whole. */
function worktreeWarningOf(params: { handedOver: HandedOver | null }): string[] {
	const { handedOver } = params
	if (handedOver === null) return []
	if ('unreadable' in handedOver)
		return [
			fillMessage({ template: PRIME_TEXTS.unreadable, values: { why: handedOver.unreadable } }),
		]
	if (!handedOver.partial) return []
	const { last, recorded } = handedOver
	if (last === null || recorded === null)
		return [
			fillMessage({
				template: PRIME_TEXTS.partialUnrecorded,
				values: { uncommitted: String(handedOver.uncommitted) },
			}),
		]
	return [
		fillMessage({
			template: PRIME_TEXTS.partial,
			values: {
				by: last.kind === 'check' ? PRIME_TEXTS.partialByCheck : (last.station ?? last.kind),
				at: last.at,
				recorded: recorded.slice(0, PRIME_TEXTS.hashLength),
				current: handedOver.current.slice(0, PRIME_TEXTS.hashLength),
				uncommitted: String(handedOver.uncommitted),
			},
		}),
	]
}

/** `brief <path> · plan <path> · design <path>`: the files that exist. */
function readPartsOf(params: { prime: Prime }): string {
	const { files } = params.prime
	return [
		fillMessage({ template: PRIME_TEXTS.readBrief, values: { path: files.brief } }),
		...(files.plan === null
			? []
			: [fillMessage({ template: PRIME_TEXTS.readPlan, values: { path: files.plan } })]),
		...(files.design === null
			? []
			: [fillMessage({ template: PRIME_TEXTS.readDesign, values: { path: files.design } })]),
	].join(PRIME_TEXTS.readSeparator)
}
