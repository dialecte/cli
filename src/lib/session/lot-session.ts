import { formatTokens } from '../events/format-tokens.ts'
import { pairRuns } from '../events/pair-runs.ts'
import { startsByRun } from '../events/paired-key.ts'
import { lotTokenTotals } from '../events/token-totals.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { ROUND_STATIONS, STEP_STATIONS } from '../store/next-station.constants.ts'
import { isEnded, runningStart } from '../store/next-station.ts'
import { runPositionOf } from '../store/station-records.ts'
import { SESSION_BUDGET, SESSION_TEXTS } from './lot-session.constants.ts'

import type { LotStatusSession } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LotEvent } from '../events/event.types.ts'
import type { LotTokenTotal, ReportedTokens } from '../events/token-totals.types.ts'
import type { StationVerdict, TimelineEntry } from '../store/next-station.types.ts'
import type { SessionBudget, SessionRenew } from './lot-session.types.ts'

/**
 * The session of a lot: what its events (in `readEvents` order) say since the last `lot.session-started`, the whole lot
 * when none was recorded; `running` is the walk's running start. `budget` defaults to `SESSION_BUDGET`.
 */
export function lotSessionOf(params: {
	events: readonly LotEvent[]
	timeline: TimelineEntry[]
	budget?: SessionBudget
}): LotStatusSession {
	const budget = params.budget ?? SESSION_BUDGET
	const paired = pairRuns({ events: [...params.events] })
	const order = new Map(paired.events.map((event, index) => [event, index]))
	const boundary = paired.events.map((event) => event.kind).lastIndexOf('lot.session-started')
	const starts = startsByRun({ runs: paired.runs })
	const ends = paired.runs.flatMap(function sessionEndOf(run) {
		const end = run.end
		const index = end === undefined ? undefined : order.get(end)
		return end?.kind === 'station.end' && index !== undefined && index > boundary ? [end] : []
	})
	const steps = distinctPositions({ ends, starts, field: 'step', keep: isStepDone })
	const rounds = distinctPositions({ ends, starts, field: 'round', keep: isRoundEnd })
	const started = paired.events[boundary]
	const running = runningStart(params.timeline)
	return {
		started:
			started === undefined ? null : { at: started.at, hosts: hostsOf({ value: started.hosts }) },
		steps,
		rounds,
		stations: ends.length,
		tokens: lotTokenTotals({ stations: ends.map(tokensOf) }).total,
		budget,
		due: dueOf({ steps, rounds, budget }),
		renew: renewOf({ events: paired.events.slice(boundary + 1) }),
		running:
			running === null ? null : { run: running.run, station: running.station, at: running.at },
	}
}

/** The session's one status line. */
export function sessionLine(params: { session: LotStatusSession; lot: string }): string {
	const { session, lot } = params
	const { renew, running } = session
	if (renew !== null)
		return fillMessage({
			template: SESSION_TEXTS.renewRecorded,
			values: { at: renew.at, reason: renew.reason, name: lot },
		})
	const head = fillMessage({ template: headOf({ session }), values: { name: lot } })
	const counts = fillMessage({
		template: SESSION_TEXTS.counts,
		values: {
			steps: counted({ count: session.steps, nouns: SESSION_TEXTS.step }),
			rounds: counted({ count: session.rounds, nouns: SESSION_TEXTS.round }),
		},
	})
	const tokens = sessionTokensText({ total: session.tokens })
	if (session.due === null) {
		const budget = fillMessage({
			template: SESSION_TEXTS.budget,
			values: { steps: String(session.budget.steps), rounds: String(session.budget.rounds) },
		})
		return `${head} ${counts} ${budget}${SESSION_TEXTS.separator}${tokens}`
	}
	const due = fillMessage({ template: SESSION_TEXTS.due, values: { due: session.due } })
	const route =
		running === null
			? fillMessage({ template: SESSION_TEXTS.renewCommand, values: { name: lot } })
			: fillMessage({
					template: SESSION_TEXTS.renewAfter,
					values: { station: running.station, run: running.run },
				})
	return `${head} ${counts}: ${due}${SESSION_TEXTS.separator}${tokens}${SESSION_TEXTS.separator}${route}`
}

/** The session's tokens as a phrase: `tokens n/a`, `tokens 1.2M`, `tokens ≥ 1.2M` (never 0 for missing). */
export function sessionTokensText(params: { total: LotTokenTotal }): string {
	const { total } = params
	if (total.value === null) return `${SESSION_TEXTS.tokens} ${SESSION_TEXTS.tokensUnknown}`
	const count = formatTokens(total.value)
	return `${SESSION_TEXTS.tokens} ${total.exact ? '' : SESSION_TEXTS.atLeast}${count}`
}

/** The head of the line: a station running names no command it would refuse (D22). */
function headOf(params: { session: LotStatusSession }): string {
	const { started, running } = params.session
	if (started !== null) return SESSION_TEXTS.head
	return running === null ? SESSION_TEXTS.headNoneStarted : SESSION_TEXTS.headNoneStartedRunning
}

/** The hosts an event names: the strings of its list, none when it holds no list. */
function hostsOf(params: { value: unknown }): string[] {
	return Array.isArray(params.value)
		? params.value.filter((host): host is string => typeof host === 'string')
		: []
}

/** The verdict of an end, when it is a string. */
function verdictOf(params: { end: LotEvent }): StationVerdict | undefined {
	return typeof params.end.verdict === 'string' ? (params.end.verdict as StationVerdict) : undefined
}

/** Whether the last station of a step ended it as done: the walk's own `isEnded`, and not sent back. */
function isStepDone(end: LotEvent): boolean {
	const verdict = verdictOf({ end })
	return (
		end.station === STEP_STATIONS.at(-1) &&
		verdict !== 'back' &&
		isEnded({ verdict, exit: typeof end.exit === 'number' ? end.exit : undefined })
	)
}

/** Whether a station of a review round ended. */
function isRoundEnd(end: LotEvent): boolean {
	return ROUND_STATIONS.some((name) => name === end.station)
}

/** How many distinct non-null steps (or rounds) the ends that pass `keep` sit at, positioned as the walk does. */
function distinctPositions(params: {
	ends: readonly LotEvent[]
	starts: ReadonlyMap<string, LotEvent>
	field: 'step' | 'round'
	keep: (end: LotEvent) => boolean
}): number {
	const places = params.ends
		.filter(params.keep)
		.map((end) => runPositionOf({ event: end, starts: params.starts })[params.field])
	return new Set(places.filter((place): place is number => place !== undefined)).size
}

/** The tokens an end reports, none when it holds none. */
function tokensOf(end: LotEvent): ReportedTokens | null {
	const { tokens } = end
	return typeof tokens === 'object' && tokens !== null ? (tokens as ReportedTokens) : null
}

/** Due: steps first, then rounds, at their thresholds. */
function dueOf(params: {
	steps: number
	rounds: number
	budget: SessionBudget
}): LotStatusSession['due'] {
	if (params.steps >= params.budget.steps) return 'steps'
	return params.rounds >= params.budget.rounds ? 'rounds' : null
}

/** The last renewal recorded among the events after the session start. */
function renewOf(params: { events: readonly LotEvent[] }): SessionRenew | null {
	const found = params.events.filter((event) => event.kind === 'lot.renew-due').at(-1)
	if (found === undefined) return null
	return {
		at: found.at,
		reason: typeof found.reason === 'string' ? found.reason : '',
		due: found.due === 'steps' || found.due === 'rounds' ? found.due : null,
		forced: found.forced === true,
		partial: found.partial === true,
	}
}

/** `1 step`, `2 steps`. */
function counted(params: { count: number; nouns: readonly [string, string] }): string {
	return `${params.count} ${params.count === 1 ? params.nouns[0] : params.nouns[1]}`
}
