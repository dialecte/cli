import { pairRuns } from '../events/pair-runs.ts'
import { startsByRun } from '../events/paired-key.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { CHECK_STEPS } from '../store/station-records.constants.ts'
import { runPositionOf } from '../store/station-records.ts'
import { PREVIOUS_LIMIT, PRIME_TEXTS, SESSION_STARTED_KIND } from './prime.constants.ts'

import type { Prime } from '../../factory/json-schema/generated/prime.schema.generated.ts'
import type { LotEvent } from '../events/event.types.ts'
import type { PrimeEntry, PrimeRecords } from './prime.types.ts'

/**
 * What happened in the last session that holds any event beside a session start (CB1 section 5.3.1): the current one,
 * else the one before it; the whole lot when no session start is recorded. Answers and transitions print as entries
 * of that session but never choose it. Cut to the last `PREVIOUS_LIMIT` behind a first entry counting the rest.
 */
export function previousOf(params: { records: PrimeRecords }): Prime['previous'] {
	const { events, runs } = pairRuns({ events: [...params.records.events] })
	const starts = startsByRun({ runs })
	const boundaries = events.flatMap((event, index) =>
		event.kind === SESSION_STARTED_KIND ? [index] : [],
	)
	// session k holds the events between boundary k - 1 and boundary k; session 0 is the lot before any start
	const sessions = [-1, ...boundaries].map((from, index) =>
		events.slice(from + 1, boundaries[index] ?? events.length),
	)
	const chosen = sessions.map((held) => held.length > 0).lastIndexOf(true)
	const session = Math.max(chosen, 0)
	const opening = session === 0 ? undefined : events[boundaries[session - 1]]
	const closing = events[boundaries[session]]
	const entries = [
		...sessions[session].flatMap((event) => eventEntryOf({ event, starts })),
		...windowed({ rows: params.records.answers ?? [], opening, closing }).map(answerEntryOf),
		...windowed({
			rows: (params.records.transitions ?? []).filter((transition) => transition.question !== null),
			opening,
			closing,
		}).map(questionEntryOf),
	].sort(byTime)
	return { from: opening?.at ?? null, entries: cutOf({ entries }) }
}

/** The rows whose time is in the session: from its opening start (none: the lot's start) to its closing one. */
function windowed<Row extends { at: string }>(params: {
	rows: readonly Row[]
	opening: LotEvent | undefined
	closing: LotEvent | undefined
}): Row[] {
	return params.rows.filter(
		(row) =>
			(params.opening === undefined || row.at >= params.opening.at) &&
			(params.closing === undefined || row.at < params.closing.at),
	)
}

/** The entry of one event of the session, none for an event that prints nothing. */
function eventEntryOf(params: {
	event: LotEvent
	starts: ReadonlyMap<string, LotEvent>
}): PrimeEntry[] {
	const { event, starts } = params
	const text = eventTextOf({ event, starts })
	return text === undefined ? [] : [{ at: event.at, text }]
}

/** The words of one event: an ended station run, a counted check, a scope or keep change, a due renewal. */
function eventTextOf(params: {
	event: LotEvent
	starts: ReadonlyMap<string, LotEvent>
}): string | undefined {
	const { event, starts } = params
	if (event.kind === 'station.end') return stationEndTextOf({ event, starts })
	if (event.kind === 'step.end')
		return CHECK_STEPS.some((check) => check === event.step) && event.throwaway !== true
			? `${String(event.step)}${outcomeOf({ event })}`
			: undefined
	if (event.kind === 'scope.changed')
		return fillMessage({
			template: PRIME_TEXTS.entryScope,
			values: {
				op: String(event.op),
				paths: stringsOf({ value: event.paths }).join(PRIME_TEXTS.entryPathSeparator),
			},
		})
	if (event.kind === 'keep.changed')
		return fillMessage({
			template: PRIME_TEXTS.entryKeep,
			values: { op: String(event.op), reason: String(event.reason) },
		})
	if (event.kind === 'lot.renew-due')
		return fillMessage({
			template: PRIME_TEXTS.entryRenew,
			values: { reason: String(event.reason) },
		})
	return undefined
}

/** `<station> step <k>` / `round <r>` / bare, then the verdict or the exit. */
function stationEndTextOf(params: {
	event: LotEvent
	starts: ReadonlyMap<string, LotEvent>
}): string {
	const { event, starts } = params
	const { step, round } = runPositionOf({ event, starts })
	const place =
		step !== undefined
			? fillMessage({ template: PRIME_TEXTS.entryStep, values: { step: String(step) } })
			: round === undefined
				? ''
				: fillMessage({ template: PRIME_TEXTS.entryRound, values: { round: String(round) } })
	return `${String(event.station)}${place}${outcomeOf({ event })}`
}

/** ` <verdict>`, else ` exit <n>`, else nothing. */
function outcomeOf(params: { event: LotEvent }): string {
	const { verdict, exit } = params.event
	if (typeof verdict === 'string')
		return fillMessage({ template: PRIME_TEXTS.entryVerdict, values: { verdict } })
	return typeof exit === 'number'
		? fillMessage({ template: PRIME_TEXTS.entryExit, values: { exit: String(exit) } })
		: ''
}

/** The strings of a list, none when it is not a list. */
function stringsOf(params: { value: unknown }): string[] {
	return Array.isArray(params.value)
		? params.value.filter((item): item is string => typeof item === 'string')
		: []
}

function answerEntryOf(answer: PrimeRecords['answers'][number]): PrimeEntry {
	return {
		at: answer.at,
		text: fillMessage({
			template: PRIME_TEXTS.entryAnswer,
			values: { question: answer.question, answer: answer.answer },
		}),
	}
}

function questionEntryOf(transition: PrimeRecords['transitions'][number]): PrimeEntry {
	const { question } = transition
	return {
		at: transition.at,
		text: fillMessage({
			template: PRIME_TEXTS.entryQuestion,
			values: {
				id: question?.id ?? '',
				audience: question?.audience ?? '',
				text: question?.text ?? '',
			},
		}),
	}
}

/** A stable order by time. */
function byTime(first: PrimeEntry, second: PrimeEntry): number {
	if (first.at === second.at) return 0
	return first.at < second.at ? -1 : 1
}

/** The last `PREVIOUS_LIMIT` entries, behind an entry counting the ones left out, at the time of the first one kept. */
function cutOf(params: { entries: PrimeEntry[] }): PrimeEntry[] {
	const { entries } = params
	if (entries.length <= PREVIOUS_LIMIT) return entries
	const kept = entries.slice(-PREVIOUS_LIMIT)
	const earlier = fillMessage({
		template: PRIME_TEXTS.earlier,
		values: { count: String(entries.length - PREVIOUS_LIMIT) },
	})
	return [{ at: kept[0].at, text: earlier }, ...kept]
}
