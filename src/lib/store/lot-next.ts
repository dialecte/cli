import { verdictOptionOf } from '../events/station-words.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { ciOkGreenOf } from '../landing/ci-ok.ts'
import { landingFlow, landingFlowOf } from '../landing/flow.ts'
import { shellQuote } from '../shell-quote.ts'
import { FAILING_NAMES_SEPARATOR, LANDED_NEXT_COMMANDS } from './lot-next.constants.ts'
import { REOPEN_FIX_NEXT } from './reopen-lot.constants.ts'
import { CHECK_NEXT_COMMANDS, NEXT_COMMANDS, STATION_NEXT_COMMANDS } from './store.constants.ts'

/** The exact next command of a lot (33S section 7, D18), with its full name: one rule for `start` and `status`. */
import type { LotStatusQuestionRecord } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LandedView } from '../landing/landed-view.types.ts'
import type { LotStateInput, LotStateReport, NextCommands, StationNext } from './store.types.ts'

/**
 * The manual line: what a real working lot asks for while no runner exists (S), as the landing flow of the lot's
 * checkout at `root` words it: `lot land <name>` in a CI-first repository, `handover write` in a hand-over one.
 */
export function manualNextOf(params: { name: string; root: string }): string {
	return fillMessage({
		template: landingFlow(landingFlowOf(params.root)).manualNext,
		values: { name: params.name },
	})
}

/** The real start a dry run asks for: the brief path as it was given, shell-quoted. */
export function startNextOf(briefPath: string): string {
	return NEXT_COMMANDS.start.replace('{brief}', shellQuote(briefPath))
}

/** The simulated start a simulated dry run names: the same brief, the same scenario (a name of the scenario table). */
export function simulatedStartNextOf(params: { briefPath: string; scenario: string }): string {
	return NEXT_COMMANDS.simulatedStart
		.replace('{brief}', shellQuote(params.briefPath))
		.replace('{scenario}', params.scenario)
}

/** The wait line: what follows an answer, and a simulated working lot; a simulated lot's carries `--timeout 60`. */
export function waitNextOf(params: { name: string; simulated: boolean }): string {
	const template = params.simulated ? NEXT_COMMANDS.simulated : NEXT_COMMANDS.wait
	return template.replace('{name}', params.name)
}

/**
 * The answer line of an open question: a person's names who answers (`--by <who>`), a caller's leaves it out (it
 * defaults to `caller`).
 */
export function answerNextOf(params: {
	name: string
	question: Pick<LotStatusQuestionRecord, 'id' | 'audience'>
}): string {
	const template =
		params.question.audience === 'person' ? NEXT_COMMANDS.answerPerson : NEXT_COMMANDS.answer
	return template.replace('{name}', params.name).replace('{question}', params.question.id)
}

/** The stop line: what a failed lot asks for. */
export function failedNextOf(name: string): string {
	return NEXT_COMMANDS.stop.replace('{name}', name)
}

/**
 * `next` and `also` per state: working -> the next station's command with the manual line in `also` when `station`
 * is given (`lot status`, 33L1 D14), else the manual line (the wait line when simulated); input-required -> the
 * answer line of the first open question; ready -> show and run the pending hand-over, or `lot result` without one;
 * failed -> the stop line; committed and canceled -> none. A ready landing lot kept on purpose (`kept`, KEEP 3.8) names
 * no `lot close` in `also`: that close would keep every item of it anyway. A ready lot landing through its change
 * request follows its landed view (`landedNextOf`).
 */
export function nextCommandsOf(params: {
	input: LotStateInput
	report: LotStateReport
	/** The next station of a real lot (`lot status` reads it); left out, a working lot gets the manual line. */
	station?: StationNext | null
	/** The lot's keep text (`keptByDecision`); undefined when it is not kept. Required: every caller says. */
	kept: string | undefined
	/** What a lot that landed shows (its heads, CI evidence, worktree); undefined when it has none. Required: every caller says. */
	landed: LandedView | undefined
	/** The route of the lot's design when it does not stand; read only for a lot landing through its change request. */
	designNext?: () => string | undefined
}): NextCommands {
	const { input, report } = params
	const name = input.identity.name
	const handover = input.registryEntry?.state === 'pending' ? input.registryEntry.name : undefined
	if (report.state === 'working' && input.identity.simulated)
		return { next: waitNextOf({ name, simulated: true }), also: [] }
	if (report.state === 'working') {
		const manual = manualNextOf({
			name,
			root: input.identity.worktree ?? input.identity.repository,
		})
		const stationCommand = params.station && stationCommandOf({ name, station: params.station })
		return stationCommand ? { next: stationCommand, also: [manual] } : { next: manual, also: [] }
	}
	const [firstOpen] = report.openQuestions
	if (report.state === 'input-required' && firstOpen !== undefined)
		return { next: answerNextOf({ name, question: firstOpen }), also: [] }
	// a lot landing through its change request: landing again says merged (committed) or queues it again
	if (report.state === 'ready' && handover !== undefined && input.landing !== undefined)
		return {
			next: landedNextOf({ name, landed: params.landed, designNext: params.designNext }),
			also: params.kept === undefined ? [NEXT_COMMANDS.close.replace('{handover}', handover)] : [],
		}
	if (
		report.state === 'ready' &&
		handover !== undefined &&
		landingFlowOf(input.identity.worktree ?? input.identity.repository) === 'ci-first'
	)
		return { next: fillMessage({ template: NEXT_COMMANDS.land, values: { name } }), also: [] }
	if (report.state === 'ready' && handover !== undefined)
		return {
			next: NEXT_COMMANDS.show.replace('{handover}', handover),
			also: [NEXT_COMMANDS.run.replace('{handover}', handover)],
		}
	if (report.state === 'ready')
		return { next: NEXT_COMMANDS.result.replace('{name}', name), also: [] }
	if (report.state === 'failed') return { next: failedNextOf(name), also: [] }
	return { next: null, also: [] }
}

/**
 * The next command of a lot ready through its change request, first match: a design that does not stand -> its route;
 * then its landed view: no worktree view -> land;
 * a change not committed (tracked or untracked, even beside a head that moved) -> commit, then land; the worktree
 * off the landed head -> land it; the landed head's newest CI record failing -> fix the
 * failing checks, commit, land (never a full gate); no record, or one whose checks do not hold the `ci-ok` job green
 * (pending beside a passed `ci-ok`, empty, another job alone) -> review, which records the checks; `ci-ok` green and not approved at that head -> a
 * person approves; approved -> land (merged, or nothing new).
 */
function landedNextOf(params: {
	name: string
	landed: LandedView | undefined
	designNext: (() => string | undefined) | undefined
}): string {
	const { name, landed } = params
	const design = params.designNext?.()
	if (design !== undefined) return design
	const land = fillMessage({ template: NEXT_COMMANDS.land, values: { name } })
	if (landed?.worktree === undefined) return land
	if (landed.worktree.dirty === true)
		return fillMessage({ template: LANDED_NEXT_COMMANDS.commit, values: { name } })
	if (landed.worktree.head !== landed.head) return land
	const { ci } = landed
	if (ci?.state === 'failing')
		return fillMessage({
			template: REOPEN_FIX_NEXT,
			values: {
				name,
				failing: ci.checks
					.filter((check) => check.outcome === 'failing')
					.map((check) => check.name)
					.join(FAILING_NAMES_SEPARATOR),
			},
		})
	if (ci === undefined || !ci.green || !ciOkGreenOf({ checks: ci.checks }))
		return fillMessage({ template: LANDED_NEXT_COMMANDS.review, values: { name } })
	if (!landed.approvedHeads.has(landed.head))
		return fillMessage({ template: LANDED_NEXT_COMMANDS.approve, values: { name } })
	return land
}

/**
 * The command of the next station (33L1 D14): a station to start (with `--step` or `--round` when the walk names
 * one), a running one to end, a check, a snapshot, the beyond-cap snapshot of the cap question; undefined for a
 * hand-over to write, an unknown position and any other answer (the manual line stands).
 */
export function stationCommandOf(params: {
	name: string
	station: StationNext
}): string | undefined {
	const { name } = params
	const { next, run } = params.station
	const round = String(next.round)
	// a station name or a run read from events.jsonl is filled as written (R1-4)
	if (next.kind === 'station' && next.station !== null)
		return `${fillMessage({ template: STATION_NEXT_COMMANDS.start, values: { name, station: next.station } })}${positionOptionOf(next)}`
	if (next.kind === 'running' && next.station !== null && run !== null)
		return runningEndCommandOf({ name, station: next.station, run })
	if (next.kind === 'check' && next.check !== null) return CHECK_NEXT_COMMANDS[next.check]
	if (next.kind === 'land') return fillMessage({ template: NEXT_COMMANDS.land, values: { name } })
	if (next.kind === 'snapshot' && next.round !== null)
		return fillMessage({ template: STATION_NEXT_COMMANDS.snapshot, values: { name, round } })
	if (next.kind === 'question' && next.round !== null)
		return fillMessage({ template: STATION_NEXT_COMMANDS.beyondCap, values: { name, round } })
	return undefined
}

/** The command that ends a running station: its end line, with the verdict placeholder for a judging station (D19). */
export function runningEndCommandOf(params: {
	name: string
	station: string
	run: string
}): string {
	const { name, station, run } = params
	return `${fillMessage({
		template: STATION_NEXT_COMMANDS.end,
		values: { name, station, run },
	})}${verdictOptionOf({ station })}`
}

/** ` --step <k>` or ` --round <r>` when the walk names the station's step or round; empty otherwise. */
function positionOptionOf(next: StationNext['next']): string {
	if (next.step !== null)
		return fillMessage({
			template: STATION_NEXT_COMMANDS.step,
			values: { step: String(next.step) },
		})
	if (next.round !== null)
		return fillMessage({
			template: STATION_NEXT_COMMANDS.round,
			values: { round: String(next.round) },
		})
	return ''
}
