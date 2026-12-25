/**
 * Hand-written station runs for the readers of an end's key (RND-1 step 1): a start and an end as the engine writes
 * them (the start's `run` is its own id), an end recorded alone, an end that names no round; and the reopened lot
 * whose `events.jsonl` holds them. Every record is raw, so a Given works on any base.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { STATION_COUNT_FIELDS } from '../src/lib/events/station-event.constants.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { LOT_NAME } from './lot-describe.constants.ts'
import { createStationLot, isWalkRecord, recordWalkUpTo, station } from './lot-station-workspace.ts'
import { writeRound } from './reopen-lot-rounds.ts'
import { VERB_NOW } from './reopen-lot.constants.ts'
import { reopenableLot, startIn, writeReadyMark, writeReopen } from './reopen-lot.ts'
import { eventOf } from './report-events.ts'
import { judgingStation } from './runner-attestation.ts'
import {
	AFTER_REOPEN_END,
	AFTER_REOPEN_START,
	END_VERDICT,
	LEGACY_END_ID,
	REOPEN_ROUND,
} from './station-end-key.constants.ts'
import { playMoves, setIdentityEffort, writeLotBrief } from './station-records-workspace.ts'

import type { LotEvent } from '../src/lib/events/event.types.ts'
import type { ReadyLot } from './landed-status-lot.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'
import type { EndCall, EndKind, KeyedRunParams } from './station-end-key.types.ts'

/** The events of one run: its start (`run` is its own id, as `lot station start` writes it) and its end. */
export function keyedRun(params: KeyedRunParams): LotEvent[] {
	const lot = params.lot ?? LOT_NAME
	const common = { lot, run: params.run, station: params.station }
	const end = eventOf({
		...common,
		id: params.endId ?? `ev-${params.run}-end`,
		at: params.endAt ?? AFTER_REOPEN_END,
		kind: 'station.end',
		...params.end,
	})
	if (params.start === null) return [end]
	const start = eventOf({
		...common,
		id: params.run,
		at: params.startAt ?? AFTER_REOPEN_START,
		kind: 'station.start',
		...params.start,
	})
	return [start, end]
}

/** `events` appended to the lot folder's `events.jsonl`. */
export function appendEvents(params: { lotFolder: string; events: LotEvent[] }): void {
	appendFileSync(
		join(params.lotFolder, STORE_FILES.events),
		params.events.map((event) => `${JSON.stringify(event)}\n`).join(''),
	)
}

/**
 * A landed lot reopened at round `REOPEN_ROUND` and landed again (its ready mark written), the snapshot of that round
 * matching the head, and `events` in its `events.jsonl`: no approving review round of its own, so the events decide.
 */
export function reopenedLotWith(params: { events: LotEvent[] }): ReadyLot {
	const lot = reopenableLot()
	writeReopen({ lot, round: REOPEN_ROUND })
	writeRound({ lot, round: REOPEN_ROUND })
	writeReadyMark({ lot })
	appendEvents({ lotFolder: lot.lotFolder, events: params.events })
	return lot
}

/** The key fields an event holds as numbers (`step`, `round`, `attempt`): what the matrix compares. */
export function keyOf(event: Record<string, unknown>): Record<string, number> {
	const key: Record<string, number> = {}
	for (const field of STATION_COUNT_FIELDS)
		if (typeof event[field] === 'number') key[field] = event[field]
	return key
}

/** A working lot of effort medium with a two-step brief and its first snapshot, run from its own folder. */
export function endKeyLot(): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 2 })
	playMoves({ lot, moves: [{ snapshot: 1 }] })
	return lot
}

/**
 * `lot station <lot> <words> --json`, its answer read as the rows compare it. A start or an end of a judging station
 * is the runner's (`judgingStation`) unless `hand` is true: an end recorded alone, or a retry matched against a stored end with no session.
 */
export function callIn(params: { lot: StationLot; words: string[]; hand?: boolean }): EndCall {
	const words = [...params.words, '--json']
	const result =
		params.hand === true ? station(params.lot, words) : judgingStation({ lot: params.lot, words })
	let json: { recorded?: string; run?: string } | undefined
	try {
		json = JSON.parse(result.output)
	} catch {
		json = undefined
	}
	return {
		exitCode: result.exitCode,
		output: result.output,
		recorded: json?.recorded,
		run: json?.run,
	}
}

/**
 * Starts `kind` through the real verb (the key words given, those of its start when left out), once the walk's records
 * before it are written (a station starts only as the walk's next): a test-reviewer of step 2 after step 1 and step 2's
 * red, a reviewer of round 1 after both steps; the run it wrote.
 */
export function startRun(params: { lot: StationLot; kind: EndKind; words?: string[] }): string {
	const { kind } = params
	recordWalkUpTo({
		lot: params.lot,
		station: kind.station,
		...(kind.field === 'step' && { step: kind.value }),
		...(kind.field === 'round' && { round: kind.value }),
	})
	const started = callIn({
		lot: params.lot,
		words: ['start', params.kind.station, ...(params.words ?? params.kind.startWords)],
	})
	if (started.run === undefined) throw new Error(`the start was refused: ${started.output}`)
	return started.run
}

/** The words of an end of `kind`: its verdict, then `tail` (`--run <run>`, a key field, `--event <id>`). */
export function endWords(params: { kind: EndKind; tail?: string[]; verdict?: string }): string[] {
	return [
		'end',
		params.kind.station,
		'--verdict',
		params.verdict ?? END_VERDICT,
		...(params.tail ?? []),
	]
}

/** The `station.end` events a case wrote in the lot's `events.jsonl`, read with plain `fs`: the walk's records left out. */
export function endEventsOf(lot: StationLot): Record<string, unknown>[] {
	return readFileSync(lot.eventsFile, 'utf8')
		.split('\n')
		.filter((line) => line !== '')
		.map((line) => JSON.parse(line) as Record<string, unknown>)
		.filter((event) => event.kind === 'station.end' && !isWalkRecord(event))
}

/** The ends as a row compares them: the key each holds. */
export function endKeysOf(lot: StationLot): Record<string, number>[] {
	return endEventsOf(lot).map(keyOf)
}

/** A pre-RND-1 end of `run` appended with plain `fs`: no key field, the verdict (a cost field) the matrix gives. */
export function writeLegacyEnd(params: { lot: StationLot; kind: EndKind; run: string }): void {
	appendEvents({
		lotFolder: params.lot.lotFolder,
		events: [
			eventOf({
				id: LEGACY_END_ID,
				at: new Date().toISOString(),
				kind: 'station.end',
				lot: params.lot.name,
				run: params.run,
				station: params.kind.station,
				verdict: END_VERDICT,
			}),
		],
	})
}

/** A `--from` file holding `fields` as one JSON object, in the lot's workspace; its path. */
export function writeFromFile(params: {
	lot: StationLot
	fields: Record<string, unknown>
}): string {
	const file = join(params.lot.workspace.workspace, 'end-from.json')
	writeFileSync(file, JSON.stringify(params.fields))
	return file
}

/** The run of a start made through `startIn` from the linked worktree of a landed lot (the verb's answer, read as JSON). */
export function startRunIn(params: { lot: ReadyLot; words: string[] }): string {
	const result = startIn({ lot: params.lot, words: [...params.words, '--json'], now: VERB_NOW })
	const run = (JSON.parse(result.output) as { run?: string }).run
	if (run === undefined) throw new Error(`the start was refused: ${result.output}`)
	return run
}
