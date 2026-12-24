/**
 * A person's skips of the walk's next review (NXT-1 D2, D3): `station-skips.jsonl` in the lot folder, append-only, read
 * in file order; the walk reads each as that station's approving end, and `lot status`, `lot report` and the card name
 * each with its signer and reason.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { appendLine } from '../events/write-event.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { isSignedText } from './keep-decisions.ts'
import {
	SKIP_RANK,
	SKIP_RUN_PREFIX,
	SKIPPABLE_PLACES,
	STATION_SKIP_KEYS,
	STATION_SKIP_LINE_LIMIT,
	STATION_SKIP_SCHEMA,
	STATION_SKIP_TEXTS,
} from './station-skips.constants.ts'
import { STORE_FILES } from './store.constants.ts'

import type { StationSkip } from '../../factory/json-schema/generated/station-skip.schema.generated.ts'
import type { TimedEntry } from './station-records.types.ts'
import type { StationSkips } from './station-skips.types.ts'

/**
 * The skips of the lot folder's `station-skips.jsonl` in file order; a line that does not read as one is counted, never
 * read (no JSON, another schema, a station that is not skippable, a place that is not its station's, a key the schema
 * does not name, a blank signer or reason, a last line without its line feed). No file: no skip.
 */
export function readStationSkips(params: { lotFolder: string }): StationSkips {
	let content: string
	try {
		content = readFileSync(stationSkipsFileOf(params), 'utf8')
	} catch {
		return { skips: [], unreadable: 0 }
	}
	const lines = content.split('\n')
	// the text after the last line feed is a line without its end: never trusted, even when it parses
	const torn = lines.pop()
	const parsed = lines.filter((text) => text !== '').map((text) => parseStationSkip({ text }))
	const skips = parsed.filter((skip) => skip !== undefined)
	const unreadable = (torn === undefined || torn === '' ? 0 : 1) + parsed.length - skips.length
	return { skips, unreadable }
}

/** Appends one skip to the lot folder's `station-skips.jsonl` in one write; refused over the line limit. */
export function appendStationSkip(params: { lotFolder: string; skip: StationSkip }): void {
	appendLine({
		file: stationSkipsFileOf(params),
		line: Buffer.from(`${JSON.stringify(params.skip)}\n`, 'utf8'),
		limit: STATION_SKIP_LINE_LIMIT,
	})
}

/**
 * The skips as the walk reads them (D3): each an approving end recorded alone, run `skip-<n>`, at its time, ranked
 * after a check or a start of the same time.
 */
export function skipTimelineEntries(params: { lotFolder: string }): TimedEntry[] {
	return readStationSkips(params).skips.map(function skipEntryOf(skip, index) {
		return {
			at: skip.at,
			rank: SKIP_RANK,
			entry: {
				kind: 'station.end',
				run: `${SKIP_RUN_PREFIX}${index + 1}`,
				station: skip.station,
				...('step' in skip ? { step: skip.step } : { round: skip.round }),
				verdict: 'approve',
				exit: 0,
			},
		}
	})
}

/**
 * The skips of a lot in words, for `lot status`, `lot report` and the card: one `skipped <station> step|round <n> (by
 * <who>: <reason>)` per skip in the order signed, then a count of the lines that do not read; none for a lot with no
 * skip.
 */
export function stationSkipTexts(params: { lotFolder: string }): string[] {
	const { skips, unreadable } = readStationSkips(params)
	const texts = skips.map(function skipText(skip) {
		const place = SKIPPABLE_PLACES[skip.station]
		const count = 'step' in skip ? skip.step : skip.round
		return fillMessage({
			template: STATION_SKIP_TEXTS.skipped,
			values: {
				station: skip.station,
				place,
				count: String(count),
				by: skip.by,
				reason: skip.reason,
			},
		})
	})
	if (unreadable === 0) return texts
	return [
		...texts,
		fillMessage({
			template: STATION_SKIP_TEXTS.unreadable,
			values: { file: STORE_FILES.stationSkips, count: String(unreadable) },
		}),
	]
}

/** The lot folder's `station-skips.jsonl`. */
export function stationSkipsFileOf(params: { lotFolder: string }): string {
	return join(params.lotFolder, STORE_FILES.stationSkips)
}

/** The skip a text holds (`station-skip.schema.json`); undefined when it does not read as one. */
function parseStationSkip(params: { text: string }): StationSkip | undefined {
	let value: unknown
	try {
		value = JSON.parse(params.text)
	} catch {
		return undefined
	}
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
	if (!Object.keys(value).every((key) => (STATION_SKIP_KEYS as readonly string[]).includes(key)))
		return undefined
	const { schema, at, station, step, round, by, reason } = value as Record<string, unknown>
	if (schema !== STATION_SKIP_SCHEMA || typeof at !== 'string') return undefined
	if (!isSignedText(by) || !isSignedText(reason)) return undefined
	const signed = { schema: STATION_SKIP_SCHEMA, at, by, reason }
	if (station === 'test-reviewer' && round === undefined && isCount(step))
		return { ...signed, station, step }
	if (station === 'reviewer' && step === undefined && isCount(round))
		return { ...signed, station, round }
	return undefined
}

/** Whether a value is an integer of at least 1. */
function isCount(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 1
}
