import { lstatSync, readlinkSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { forecastViewOf } from '../lib/coordination/forecast-view.ts'
import { designJsonLine, designStatusJson } from '../lib/design/design-line.ts'
import { shownDesignNextOf, shownDesignStandingOf } from '../lib/design/design-standing.ts'
import { isFolder, realPathOf } from '../lib/file-system.ts'
import { readStoreEntries } from '../lib/handover/handover-store-read.ts'
import { GENERIC_NOUNS } from '../lib/host/host.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { landedViewOf } from '../lib/landing/landed-view.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { independentLedgerRounds, readReviewLedger } from '../lib/review-rounds/ledger-rounds.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { snapshotRounds } from '../lib/review-rounds/round-names.ts'
import { goAheadText } from '../lib/risk/risk-reason.ts'
import { riskCapOf, riskStandingOf } from '../lib/risk/risk-records.ts'
import { RISK_EFFORT_BELOW_LINE, RISK_LINE_SOURCE } from '../lib/risk/risk.constants.ts'
import { LOCAL_TESTS_LINE } from '../lib/session/local-test-set.constants.ts'
import { keepJsonOf } from '../lib/store/keep-decisions.ts'
import { lotDamagedExit, lotRefusalExit, lotUsageExit } from '../lib/store/lot-exits.ts'
import { keptByDecision } from '../lib/store/lot-keep.ts'
import { nextCommandsOf } from '../lib/store/lot-next.ts'
import {
	lotScopeOf,
	readBriefStepCount,
	readCheckedLotState,
	registryOfLotFolder,
} from '../lib/store/lot-records.ts'
import { isClosedState, lotState } from '../lib/store/lot-state.ts'
import { REOPEN_STATUS_SUFFIX } from '../lib/store/reopen-lot.constants.ts'
import { noLotRefusal, requiredLotOf } from '../lib/store/resolve-lot.ts'
import { scopeChangesText } from '../lib/store/scope-changes.ts'
import { STACK_STATUS_LINE } from '../lib/store/stack.constants.ts'
import { stackTextOf } from '../lib/store/stack.ts'
import {
	readBeyondCapRows,
	readStationRecords,
	stationNextOf,
} from '../lib/store/station-records.ts'
import { stationSkipTexts } from '../lib/store/station-skips.ts'
import { LOT_JSON_SCHEMA, LOT_LINK_SEGMENTS } from '../lib/store/store.constants.ts'
import { eventsOf, sessionLinesOf, sessionStatusOf } from './lot-status-session.ts'
import {
	CHECK_WORDS,
	STATION_LINE,
	STATION_WHAT,
	STATUS_FLAGS,
	SCOPE_STATUS_LINE,
	STATUS_MAX_LINES,
	STATUS_USAGE_REASONS,
} from './lot-status.constants.ts'

/**
 * `dialecte lot status <id> [--json]`: the lot's state derived from the records; writes nothing, starts no process
 * (nothing this module reaches imports a child process). Its caller hands it what is read beyond the files
 * (`StatusLanding`): the lot's landing as git alone reads it (a merged lot shows committed, nothing written) and the
 * stack line, its parent read through the one lot reader with the host.
 */
import type {
	LotStatusEffort,
	LotStatusJson,
	LotStatusLinkCheck,
	LotStatusQuestion,
	LotStatusRounds,
	LotStatusWorktreeCheck,
} from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { LotEvent } from '../lib/events/event.types.ts'
import type { StoreEntry } from '../lib/handover/handover.types.ts'
import type { StatusLanding } from '../lib/landing/lot-landing.types.ts'
import type { KeepDecision } from '../lib/store/keep-decisions.types.ts'
import type {
	LotIdentity,
	LotStateInput,
	LotStateName,
	LotStateReport,
} from '../lib/store/store.types.ts'

/**
 * The status of the lot `<id>` names, as text or `--json`; a damaged lot answers `damaged` with its reason and the
 * stop to run (exit 6); a usage error or a refusal exits 2 (JSON with `next: null` under `--json`).
 */
export function lotStatus(params: {
	cwd: string
	/** The words after the verb: `<id>` and the options. */
	argv: string[]
	/** The landing reads beyond the files (git, the host), from the caller; files only when left out. */
	landing?: StatusLanding
	/** The lot's local test set, from the caller (it reads git); none said when left out. */
	localTestsOf?: (params: { status: LotStatusJson }) => string | undefined
}): CommandResult {
	const read = readArguments({ argv: params.argv, valueOptions: [], flags: STATUS_FLAGS })
	if (typeof read === 'string')
		return lotUsageExit({ reason: read, json: params.argv.includes(JSON_FLAG) })
	const json = read.flags.has('json')
	const [id, ...extra] = read.words
	if (id === undefined) return lotUsageExit({ reason: STATUS_USAGE_REASONS.noId, json })
	if (extra.length > 0)
		return lotUsageExit({
			reason: STATUS_USAGE_REASONS.extra.replace('{extra}', extra.join(' ')),
			json,
		})
	const required = requiredLotOf({ argument: id, cwd: params.cwd, mode: 'read' })
	if ('exitCode' in required) return lotRefusalExit({ lines: required.lines, json })
	const lotFolder = required.lot
	const registry = registryOfLotFolder(lotFolder)
	const entries = readStoreEntries(registry)
	const checked = readCheckedLotState({ lotFolder, registry, entries })
	if (checked === undefined) return lotRefusalExit({ lines: [noLotRefusal(id)], json })
	if ('damage' in checked) return lotDamagedExit({ lotFolder, damage: checked.damage, json })
	const derived = lotStatusOfInput({
		input: withMergedTip({ input: checked.input, lotFolder, landing: params.landing }),
		keep: checked.keep,
		lotFolder,
		entries,
		landing: params.landing,
	})
	const tests = params.localTestsOf?.({ status: derived })
	const status: LotStatusJson = { ...derived, ...(tests !== undefined && { tests }) }
	if (!json) return { exitCode: 0, output: textOf(lotStatusLines(status)) }
	// this command's own JSON (33CO 4.6): the forecast read once, with the registry entries read above; the text shows
	// none, and the readers of many lots (inbox, lot wait) share lotStatusOf and read no forecast
	const shown: LotStatusJson = { ...status, forecast: forecastViewOf({ lotFolder, entries }) }
	return { exitCode: 0, output: jsonOf(shown, 2) }
}

/**
 * The status JSON of the lot folder (33S section 7, D17), read from its records; undefined when it holds no
 * readable identity. Reads files only.
 */
export function lotStatusOf(params: {
	lotFolder: string
	/** The registry's entries, read once by a reader of many lots; read here when left out. */
	entries?: readonly StoreEntry[]
}): LotStatusJson | undefined {
	const { lotFolder } = params
	const registry = registryOfLotFolder(lotFolder)
	const entries = params.entries ?? readStoreEntries(registry)
	const checked = readCheckedLotState({ lotFolder, registry, entries })
	if (checked === undefined || !('input' in checked)) return undefined
	return lotStatusOfInput({ input: checked.input, keep: checked.keep, lotFolder, entries })
}

/**
 * How a lot's design route is read for its next line: through the reader the caller hands in (`landing.designNextOf`,
 * as `lot approve` reads it) when the lot has a worktree, none for a lot without one; from files only otherwise.
 */
function designNextReaderOf(params: {
	lotFolder: string
	worktree: string | null
	landing: StatusLanding | undefined
}): (() => string | undefined) | undefined {
	const { lotFolder, worktree, landing } = params
	const reader = landing?.designNextOf
	if (reader === undefined) return () => shownDesignNextOf({ lotFolder })
	if (worktree === null) return undefined
	return () => reader({ lotFolder, worktree })
}

/**
 * The status JSON of a lot (33S section 7, D17) from its records already read, with the registry's entries they
 * were read with: the next station from the lot folder's and the worktree's records (33L1 section 4), a lot ready
 * through its change request led by its landed view (`landedViewOf`: its worktree read by `landing` when handed, else
 * from git's files). Reads files only.
 */
export function lotStatusOfInput(params: {
	input: LotStateInput
	/** The lot's keep as its one reader read it (KEEP 3.6); undefined when not kept. Required: every builder says. */
	keep: KeepDecision | undefined
	lotFolder: string
	entries: readonly StoreEntry[]
	/** The landing reads beyond the files (the stack line, the worktree as git reads it); files only when left out. */
	landing?: StatusLanding
	/** The lot's events when the caller holds them (the station answers from them); read from the file when omitted. */
	events?: readonly LotEvent[]
}): LotStatusJson {
	const { input, lotFolder } = params
	const { identity } = input
	const report = lotState(input)
	const last = input.transitions.at(-1)
	const events = eventsOf({ lotFolder, events: params.events })
	// a simulated lot has no walk (no station next), but its stations are recorded: the session block reads them
	const records = readStationRecords({ lotFolder, input, events })
	const station = identity.simulated ? null : stationNextOf({ input, records })
	const { next, also } = nextCommandsOf({
		input,
		report,
		station,
		kept: keptByDecision({ keep: params.keep }),
		landed: landedViewOf({ input, report, lotFolder, worktreeAt: params.landing?.worktreeAt }),
		designNext: designNextReaderOf({
			lotFolder,
			worktree: identity.worktree,
			landing: params.landing,
		}),
	})
	return {
		schema: LOT_JSON_SCHEMA,
		lot: identity.name,
		index: identity.index,
		feature: identity.feature,
		repository: identity.repository,
		branch: identity.branch,
		base: identity.base,
		worktree: identity.worktree,
		folder: lotFolder,
		state: report.state,
		since: report.since,
		limit: report.limit,
		runner: identity.simulated ? 'simulated' : 'manual',
		position:
			last === undefined
				? null
				: {
						step: last.position.step,
						of: last.position.of,
						station: last.position.station ?? null,
						round: last.position.round ?? null,
					},
		questions: questionsOf({ input, report }),
		answered: input.answers.length,
		handover: input.registryEntry
			? { name: input.registryEntry.name, state: input.registryEntry.state }
			: null,
		effort: effortStatusOf({ identity, lotFolder }),
		simulated: identity.simulated,
		scenario: identity.scenario,
		checks: checksOf({ identity, lotFolder, state: report.state }),
		notes: otherFolderNotes(params),
		scope: lotScopeOf({ lotFolder }),
		next,
		also,
		station: station?.next ?? null,
		rounds: roundsOf({ input, lotFolder }),
		...stackStatusOf({ lotFolder, landing: params.landing }),
		...designStatusOf({ lotFolder }),
		kept: keepJsonOf({ keep: params.keep }),
		session: sessionStatusOf({ state: report.state, events, timeline: records.timeline }),
		...(report.reopened !== undefined && { reopened: report.reopened }),
	}
}

/**
 * The design block of a lot that needs a design or recorded anything about it (DESIGN-GATE section 4), the approver
 * by kind, and its line; none for a lot that needs none and recorded none.
 */
function designStatusOf(params: { lotFolder: string }): Pick<LotStatusJson, 'design'> {
	const standing = shownDesignStandingOf(params)
	return standing === undefined ? {} : { design: designStatusJson(standing) }
}

/**
 * The stack field of a lot started on another: its parent read through the one lot reader when the caller hands it,
 * else from files only; none when not stacked.
 */
function stackStatusOf(params: { lotFolder: string; landing: StatusLanding | undefined }): {
	stack?: string
} {
	const stack =
		params.landing === undefined
			? stackTextOf({ lotFolder: params.lotFolder, nouns: GENERIC_NOUNS })
			: params.landing.stackLineOf({ lotFolder: params.lotFolder })
	return stack === undefined ? {} : { stack }
}

/**
 * The lot's records with the tip git alone reads merged (a squash read offline, a merge), never written: reading
 * shows the lot committed and changes nothing. As read when the lot is committed already or no reader is handed in.
 */
function withMergedTip(params: {
	input: LotStateInput
	lotFolder: string
	landing: StatusLanding | undefined
}): LotStateInput {
	const { input, landing } = params
	if (landing === undefined || lotState(input).state === 'committed') return input
	const tip = landing.mergedTipOf({ lotFolder: params.lotFolder })
	return tip === undefined ? input : { ...input, landed: { tip } }
}

/**
 * The effort block of a lot's status (33L1 D25): the effective effort and where it came from (`risk-line` for an
 * effort line, else the identity's source), the last derived line's class and whether the effort is below it; null
 * when no effort is recorded.
 */
function effortStatusOf(params: {
	identity: LotIdentity
	lotFolder: string
}): LotStatusEffort | null {
	const standing = riskStandingOf({ folder: params.lotFolder })
	if (standing.effort === undefined) return null
	const { derived } = standing
	return {
		level: standing.effort,
		source: standing.effortLine === undefined ? params.identity.effort.source : RISK_LINE_SOURCE,
		riskClass:
			derived === undefined
				? null
				: { class: derived.class, at: derived.at, reasons: derived.reasons },
		below: standing.below,
	}
}

/**
 * The rounds block of a lot's status: the snapshots, the effort the cap is taken from (D2) and that cap, the brief's
 * step count, the beyond-cap rows with their author and reason, the distinct ledger rounds above the last snapshot
 * (33L1 section 6).
 */
function roundsOf(params: { input: LotStateInput; lotFolder: string }): LotStatusRounds {
	const { lotFolder } = params
	const snapshots = snapshotRounds(lotFolder)
	const { cap, effort } = riskCapOf({ folder: lotFolder })
	return {
		review: snapshots.length,
		cap: effort === undefined ? null : cap,
		effort: effort ?? null,
		steps: readBriefStepCount({ lotFolder }),
		beyondCap: readBeyondCapRows({ lotFolder }),
		independent: independentLedgerRounds({
			ledger: readReviewLedger({ folder: lotFolder }),
			lastRound: Math.max(0, ...snapshots),
		}).length,
	}
}

/** The open questions with the time their transition asked them. */
function questionsOf(params: {
	input: LotStateInput
	report: LotStateReport
}): LotStatusQuestion[] {
	return params.report.openQuestions.map((question) => ({
		id: question.id,
		audience: question.audience,
		station: question.station,
		text: question.text,
		...(question.options === undefined ? {} : { options: question.options }),
		...(question.details === undefined ? {} : { details: question.details }),
		...(question.ask === undefined ? {} : { ask: question.ask }),
		asked:
			params.input.transitions.find((transition) => transition.question?.id === question.id)?.at ??
			'',
	}))
}

/**
 * The worktree and its link as they are on disk; null for a simulated lot (no worktree), which carries instead the
 * findings its start recorded (`wouldRefuse`); a real lot refuses at its start, so it holds none. A closed lot whose
 * worktree is gone reads `removed`, no link checked: a close removes it, nothing to warn about.
 */
function checksOf(params: {
	identity: LotIdentity
	lotFolder: string
	state: LotStateName
}): LotStatusJson['checks'] {
	const { identity } = params
	if (identity.worktree === null)
		return { worktree: null, link: null, wouldRefuse: identity.wouldRefuse ?? [] }
	if (isClosedState(params.state) && !isFolder(identity.worktree))
		return { worktree: 'removed', link: null, wouldRefuse: [] }
	const worktree: LotStatusWorktreeCheck = isFolder(identity.worktree) ? 'present' : 'missing'
	return {
		worktree,
		link: linkCheckOf({
			link: join(identity.worktree, ...LOT_LINK_SEGMENTS),
			lotFolder: params.lotFolder,
		}),
		wouldRefuse: [],
	}
}

function linkCheckOf(params: { link: string; lotFolder: string }): LotStatusLinkCheck {
	try {
		if (!lstatSync(params.link).isSymbolicLink()) return 'wrong'
	} catch {
		return 'missing'
	}
	let target: string
	try {
		target = realpathSync(params.link)
	} catch {
		return 'dangling'
	}
	return target === params.lotFolder ||
		resolve(dirname(params.link), readlinkSync(params.link)) === params.lotFolder
		? 'present'
		: 'wrong'
}

/**
 * A note per registry entry holding the lot's worktree and branch in another folder: a hand-over written without
 * `--out <full name>`, which the lot does not see.
 */
function otherFolderNotes(params: {
	input: LotStateInput
	lotFolder: string
	entries: readonly StoreEntry[]
}): string[] {
	const { identity } = params.input
	if (identity.worktree === null) return []
	const worktree = realPathOf(identity.worktree)
	const lotFolder = realPathOf(params.lotFolder)
	return params.entries
		.filter(
			(entry) =>
				entry.branch === identity.branch &&
				realPathOf(entry.worktree) === worktree &&
				realPathOf(entry.folder) !== lotFolder,
		)
		.map(
			(entry) =>
				`the hand-over ${entry.name} holds this lot's worktree and branch in ${entry.folder}: the lot sees no hand-over until one is written with --out ${identity.name}`,
		)
}

/**
 * The text form of a status, five lines at most, plus the session line, the skips and the local tests line: the state
 * line, the next station (33L1 D20.2-3), each skip a person signed (read from the lot folder, NXT-1 D3), the session
 * (CB1 D4), the position, the open questions, the checks when not all present, next, also and the local tests.
 */
export function lotStatusLines(status: LotStatusJson): string[] {
	const { station } = status.position ?? {}
	const position = status.position
		? `step ${status.position.step} of ${status.position.of}${station ? `, ${station}` : ''}${status.position.round === null ? '' : `, round ${status.position.round}`}`
		: undefined
	const [first] = status.questions
	const missing = checksText(status.checks)
	const allRest = [
		status.design === undefined ? undefined : designJsonLine(status.design),
		belowLineOf(status),
		first ? `questions: ${status.questions.length} open, ${first.id}: ${first.text}` : undefined,
		missing ? `checks: ${missing}` : undefined,
		status.next === null ? undefined : `next: ${status.next}`,
		status.also.length > 0 ? `also: ${status.also.join(' | ')}` : undefined,
	].filter((line): line is string => line !== undefined)
	const reopened =
		status.reopened === undefined
			? ''
			: fillMessage({ template: REOPEN_STATUS_SUFFIX, values: { reason: status.reopened.reason } })
	const state = `${status.lot} ${status.state} since ${status.since}${reopened}${status.limit ? ' (limit: run again)' : ''}`
	const stationLine = stationLineOf(status)
	// a stacked lot names its parent under the state lines: what it lands on outranks every later line, the also
	// line given up first when the five are taken
	const stackLine =
		status.stack === undefined
			? []
			: [fillMessage({ template: STACK_STATUS_LINE, values: { stack: status.stack } })]
	// the session line has its own slot (CB1 D4), and so has each skip a person signed (NXT-1 D3): the limit grows by
	// the lines they print
	const sessionLines = sessionLinesOf(status)
	const skipLines = stationSkipTexts({ lotFolder: status.folder })
	const limit = STATUS_MAX_LINES + sessionLines.length + skipLines.length
	const head = [
		state,
		...(stationLine === undefined ? [] : [stationLine]),
		...skipLines,
		...sessionLines,
		...stackLine,
	]
	const rest = stackLine.length === 0 ? allRest : allRest.slice(0, Math.max(0, limit - head.length))
	// the lines given up when every other one is needed: the position first, then the scope changes (a recorded
	// decision outranks the step count the station line already gives)
	const changes = scopeChangesText({ scope: status.scope, withReason: false })
	const scope =
		changes !== undefined && head.length + rest.length + 1 <= limit
			? [fillMessage({ template: SCOPE_STATUS_LINE, values: { changes } })]
			: []
	const withPosition =
		position && head.length + scope.length + rest.length + 1 <= limit ? [position] : []
	// the local test set has its own slot, outside the budget: it pushes no line out (CF-2 D2)
	const testsLine =
		status.tests === undefined
			? []
			: [fillMessage({ template: LOCAL_TESTS_LINE, values: { tests: status.tests } })]
	return [...head, ...withPosition, ...scope, ...rest, ...testsLine]
}

/**
 * The station line: `station <what> · round <r|->/<cap|-> · effort <level|->`; none for a simulated lot and a walk
 * that names nothing (`none`). The effort and the step count are the JSON's rounds block (33L1 D13, D2; R1-13).
 */
function stationLineOf(status: LotStatusJson): string | undefined {
	const { station } = status
	if (station === null || station.kind === 'none') return undefined
	const what = stationWhatOf({ status, station })
	return fillMessage({
		template: STATION_LINE.line,
		values: {
			what,
			round: station.round === null ? STATION_LINE.none : String(station.round),
			cap: status.rounds.cap === null ? STATION_LINE.none : String(status.rounds.cap),
			effort: status.rounds.effort ?? STATION_LINE.none,
		},
	})
}

/** What the station line names (33L1 D20.2): the station, the check, the snapshot, the question, the answer. */
export function stationWhatOf(params: {
	status: LotStatusJson
	station: NonNullable<LotStatusJson['station']>
}): string {
	const { status, station } = params
	const template =
		station.kind === 'station' ? stationTemplateOf(station) : STATION_WHAT[station.kind]
	return fillMessage({
		template,
		values: {
			station: station.station ?? STATION_LINE.none,
			step: String(station.step),
			of: String(status.rounds.steps),
			round: String(station.round),
			why: station.why,
			check: station.check === null ? STATION_LINE.none : CHECK_WORDS[station.check],
			question: status.questions[0]?.id ?? STATION_LINE.none,
		},
	})
}

/** A station to run: with its step and the brief's step count, with its round, or alone. */
function stationTemplateOf(station: NonNullable<LotStatusJson['station']>): string {
	if (station.step !== null) return STATION_LINE.stationStep
	return station.round === null ? STATION_LINE.station : STATION_LINE.stationRound
}

/**
 * The line of an effort below its risk class, naming the class it is held to (the highest of the last derived class and
 * the effort line's, read from the lot folder: the JSON's `riskClass` is the derived line alone) and its go-ahead
 * (D30); undefined when it is not below.
 */
function belowLineOf(status: LotStatusJson): string | undefined {
	const { effort } = status
	if (effort === null || !effort.below) return undefined
	const { comparedClass, effortLine } = riskStandingOf({ folder: status.folder })
	if (comparedClass === undefined) return undefined
	return fillMessage({
		template: RISK_EFFORT_BELOW_LINE,
		values: { effort: effort.level, class: comparedClass, goAhead: goAheadText({ effortLine }) },
	})
}

/** The checks that are not `present`, as `worktree missing, link dangling`; empty when all are. */
function checksText(checks: LotStatusJson['checks']): string {
	if (checks.worktree === 'missing') return 'worktree missing'
	if (checks.worktree === 'removed' || checks.link === null || checks.link === 'present') return ''
	return `link ${checks.link}`
}
