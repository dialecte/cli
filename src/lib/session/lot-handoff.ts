/**
 * The hand-off of a lot: the caller's file, and the record a station's end appends to the lot's stream in the lot's
 * repository (`lots/<lot id in lower case>`, so that one lot has one spelling).
 */
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'

import { isRecord } from '../../factory/is-record.ts'
import { appendRecord } from '../../factory/records/append-record.ts'
import { composeRecord } from '../../factory/records/compose-record.ts'
import { HANDOFF_KIND, RECORD_KINDS } from '../../factory/records/kinds/record-kinds.constants.ts'
import { readForDisplay } from '../../factory/records/read-records.ts'
import {
	readStream,
	refNameOf,
	streamNameFaultOf,
	streamOf,
} from '../../factory/records/read-stream.ts'
import {
	DAMAGE_WHYS,
	MOST_RECORD_BYTES,
	STORE_WHYS,
} from '../../factory/records/record-store.constants.ts'
import { REFUSAL_WHYS } from '../../factory/records/records.constants.ts'
import { recordStampOf } from '../../factory/records/ulid.ts'
import { STATION_END_KIND } from '../events/station-reviews.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { STATION_VERB } from '../review-rounds/review-rounds.constants.ts'
import { PATH_OR_LINK_LABEL, PLAN_ENTRY_ID_LABEL } from '../store/public-text.constants.ts'
import {
	folderPlanEntryIds,
	holdsPlanEntryId,
	publicTextLabel,
	referenceLabelIn,
} from '../store/public-text.ts'
import {
	HANDOFF_BODY_FIELD,
	HANDOFF_ENTRY_KEYS,
	HANDOFF_FILE_KEYS,
	HANDOFF_LINES,
	HANDOFF_LINK_LABEL,
	HANDOFF_LINK_PATTERN,
	HANDOFF_ON_BEHALF_OF,
	HANDOFF_OUTCOMES,
} from './lot-handoff.constants.ts'

import type {
	DisplayEntry,
	FactoryRecord,
	RecordFault,
} from '../../factory/records/records.types.ts'
import type {
	HandoffBody,
	HandoffFailure,
	HandoffFileRead,
	HandoffNote,
	HandoffStreamFault,
	ReadHandoffParams,
	RecordedHandoff,
	RecordHandoffParams,
	ShownHandoff,
} from './lot-handoff.types.ts'

/** The stream of a lot's records. */
export function handoffStreamOf(params: { lot: string }): string {
	return streamOf({ subject: { kind: 'lot', id: params.lot.toLowerCase() } })
}

/** Why the lot's stream cannot be named; nothing when it can. */
export function handoffStreamFaultOf(params: {
	root: string
	lot: string
}): HandoffStreamFault | undefined {
	const stream = handoffStreamOf(params)
	const ref = refNameOf({ stream, visibility: 'shared' })
	const named = streamNameFaultOf({ root: params.root, ref, stream })
	return named && { unnameable: named.unnameable, why: named.fault.why }
}

/** The note of the `--handoff` file, or every fault of it. */
export function readHandoffFile(params: { file: string }): HandoffFileRead {
	const { file } = params
	let text: string
	try {
		text = readFileSync(file, 'utf8')
	} catch (error) {
		const code = String((error as NodeJS.ErrnoException).code)
		return {
			faults: [fillMessage({ template: HANDOFF_LINES.unreadableFile, values: { file, code } })],
		}
	}
	let value: unknown
	try {
		value = JSON.parse(text)
	} catch {
		return { faults: [fillMessage({ template: HANDOFF_LINES.notJson, values: { file } })] }
	}
	if (!isRecord(value))
		return { faults: [fillMessage({ template: HANDOFF_LINES.notObject, values: { file } })] }
	const { summary, left } = value
	const faults = [
		...unknownKeyFaults({ value, keys: HANDOFF_FILE_KEYS, at: '' }),
		...textFaults({ value: summary, field: 'summary' }),
		...leftFaults(left),
	]
	if (faults.length > 0) return { faults }
	return { note: value as HandoffNote }
}

/**
 * The hand-off `lot prime` shows: the current record of the run that ended last and left one, with the stations
 * ended since without one; nothing when no run left one or the lot's id names no stream. A damaged hand-off record,
 * or a last run whose records are all superseded, is answered as unreadable: no older note stands in for it.
 */
export function readHandoff(params: ReadHandoffParams): ShownHandoff | undefined {
	const { root, lot, events } = params
	const named = handoffStreamFaultOf({ root, lot })
	if (named !== undefined) return named.unnameable ? undefined : { unreadable: named.why }
	const read = readStream({ root, stream: handoffStreamOf({ lot }), visibility: 'shared' })
	if (!read.ok) return { unreadable: whyOf(read.faults) }
	const entries = readForDisplay({ records: read.records, registry: RECORD_KINDS })
	const damaged = damagedWhyOf(entries)
	if (damaged !== undefined) return { unreadable: damaged }
	const newer = entries.some((entry) => entry.type === 'card' && entry.card === 'newer')
	const current = new Map(
		entries.flatMap(function currentByRun(entry): [unknown, FactoryRecord][] {
			if (entry.type !== 'record' || entry.superseded || entry.record.kind !== HANDOFF_KIND)
				return []
			return [[entry.record.body.run, entry.record]]
		}),
	)
	const hidden = new Set<unknown>(
		entries.flatMap(function hiddenRun(entry) {
			if (entry.type !== 'record' || entry.record.kind !== HANDOFF_KIND) return []
			return current.has(entry.record.body.run) ? [] : [entry.record.body.run]
		}),
	)
	const ends = events.filter((event) => event.kind === STATION_END_KIND).reverse()
	const position = ends.findIndex((end) => current.has(end.run) || hidden.has(end.run))
	const record = current.get(ends[position]?.run)
	if (record === undefined) return newer ? { unreadable: HANDOFF_LINES.newer } : undefined
	const { fromStation, summary, left } = record.body as HandoffBody
	const endedSince = ends
		.slice(0, position)
		.map((end) => String(end.station))
		.reverse()
	return {
		station: fromStation,
		at: record.writtenAt,
		summary,
		left: [...left],
		...(endedSince.length > 0 && { endedSince }),
		...(newer && { newer }),
	}
}

function leftFaults(left: unknown): string[] {
	if (left === undefined)
		return [fillMessage({ template: HANDOFF_LINES.missing, values: { field: 'left' } })]
	if (!Array.isArray(left))
		return [fillMessage({ template: HANDOFF_LINES.notList, values: { field: 'left' } })]
	return left.flatMap(function entryFaults(entry: unknown, index) {
		const field = `left[${index}]`
		if (!isRecord(entry))
			return [fillMessage({ template: HANDOFF_LINES.notEntry, values: { field } })]
		return [
			...unknownKeyFaults({ value: entry, keys: HANDOFF_ENTRY_KEYS, at: `${field}.` }),
			...textFaults({ value: entry.text, field: `${field}.text` }),
			...(entry.at === undefined ? [] : textFaults({ value: entry.at, field: `${field}.at` })),
		]
	})
}

function unknownKeyFaults(params: {
	value: Record<string, unknown>
	keys: readonly string[]
	at: string
}): string[] {
	return Object.keys(params.value)
		.filter((key) => !params.keys.includes(key))
		.map((key) =>
			fillMessage({ template: HANDOFF_LINES.unknownKey, values: { field: `${params.at}${key}` } }),
		)
}

function textFaults(params: { value: unknown; field: string }): string[] {
	const { value, field } = params
	if (value === undefined)
		return [fillMessage({ template: HANDOFF_LINES.missing, values: { field } })]
	if (typeof value === 'string' && value !== '') return []
	return [fillMessage({ template: HANDOFF_LINES.notText, values: { field } })]
}

/**
 * Appends the note of one run to the lot's stream: the same words again write nothing, other words supersede the
 * record of the run.
 */
export function recordHandoff(params: RecordHandoffParams): RecordedHandoff {
	const { root, station, run, note, ended } = params
	const stream = handoffStreamOf(params)
	const body = { fromStation: station, run, summary: note.summary, left: note.left }
	const read = readStream({ root, stream, visibility: 'shared' })
	if (!read.ok)
		return failedOn({ why: whyOf(read.faults), ended, retries: mayPassAgain(read.faults) })
	const entries = readForDisplay({ records: read.records, registry: RECORD_KINDS })
	const held = entries.flatMap(function currentOfRun(entry) {
		if (entry.type !== 'record' || entry.superseded) return []
		return isOfRun({ record: entry.record, run }) ? [entry.record] : []
	})
	if (held.some((record) => isDeepStrictEqual(record.body, body)))
		return { outcome: HANDOFF_OUTCOMES.already }
	// before anything is composed: the store refuses the append, and the caller's file is not at fault
	const damaged = damagedWhyOf(entries)
	if (damaged !== undefined) return failedOn({ why: damaged, ended, retries: false })

	const ids = folderPlanEntryIds({ folder: params.lotFolder })
	const checks = {
		text: (text: string) => publicTextLabel({ text, root, ids }),
		// a path keeps the path check off, so the plan entry ids are asked for apart
		path: (text: string) =>
			(HANDOFF_LINK_PATTERN.test(text) ? HANDOFF_LINK_LABEL : undefined) ??
			referenceLabelIn({ text, root }) ??
			(holdsPlanEntryId({ text, ids }) ? PLAN_ENTRY_ID_LABEL : undefined),
	}
	// the record's body and author take the station's name as a plain string: no kind rule checks its words
	const label = stationLabelOf({ station, check: checks.text })
	if (label !== undefined)
		return {
			refused: [fillMessage({ template: HANDOFF_LINES.station, values: { station, label } })],
		}
	const repositories = { own: undefined, visibilityOf: () => undefined }
	const stamp = recordStampOf({ at: params.now ?? new Date(), random: randomBytes(10) })
	let replaced = false
	const appended = appendRecord({
		root,
		stream,
		kind: HANDOFF_KIND,
		registry: RECORD_KINDS,
		checks,
		repositories,
		compose: function compose(records) {
			const superseded = new Set(records.flatMap((record) => record.supersedes))
			const current = records.filter(
				(record) => !superseded.has(record.id) && isOfRun({ record, run }),
			)
			replaced = current.length > 0
			return composeRecord({
				draft: {
					stamp,
					kind: HANDOFF_KIND,
					subject: { kind: 'lot', id: params.lot.toLowerCase() },
					author: {
						actor: `role:${station}`,
						onBehalfOf: HANDOFF_ON_BEHALF_OF,
						via: { runner: 'host' },
					},
					parents: [],
					supersedes: current.map((record) => record.id),
					body,
				},
				registry: RECORD_KINDS,
				checks,
				repositories,
			})
		},
	})
	if (appended.ok)
		return { outcome: replaced ? HANDOFF_OUTCOMES.replaced : HANDOFF_OUTCOMES.recorded }
	const tooLarge = appended.faults.find(isTooLarge)
	if (tooLarge !== undefined)
		return {
			refused: [fillMessage({ template: HANDOFF_LINES.tooLarge, values: { why: tooLarge.why } })],
		}
	const isOfTheNote = appended.faults.every((fault) => fault.field.startsWith(HANDOFF_BODY_FIELD))
	if (isOfTheNote) return { refused: appended.faults.map(refusalLineOf) }
	const { faults } = appended
	return failedOn({ why: whyOf(faults), ended, retries: mayPassAgain(faults) })
}

/** Whether the same command may pass later: not over a damaged stream, nor over a newer cli's record. */
function mayPassAgain(faults: readonly RecordFault[]): boolean {
	const lasting: readonly string[] = [REFUSAL_WHYS.newer, ...Object.values(DAMAGE_WHYS)]
	return !faults.some((fault) => lasting.includes(fault.why))
}

/** The label the station's name holds; a check that cannot be made says so in its place, never passes. */
function stationLabelOf(params: {
	station: string
	check: (text: string) => string | undefined
}): string | undefined {
	try {
		return params.check(params.station)
	} catch {
		return REFUSAL_WHYS.notChecked
	}
}

/** The store measures the whole record; its size is the note's doing. */
function isTooLarge(fault: RecordFault): boolean {
	const why = STORE_WHYS.tooLarge.replace('{bytes}', String(MOST_RECORD_BYTES))
	return fault.field === 'record' && fault.why === why
}

/** Each fault of each damaged hand-off record, by the record's id; nothing without one. */
function damagedWhyOf(entries: readonly DisplayEntry[]): string | undefined {
	const lines = entries.flatMap(function faultLines(entry) {
		if (entry.type !== 'card' || entry.card !== 'damaged' || entry.kind !== HANDOFF_KIND) return []
		const { id } = entry
		return entry.faults.map(({ field, why }) =>
			fillMessage({ template: HANDOFF_LINES.damaged, values: { id, field, why } }),
		)
	})
	return lines.length > 0 ? lines.join('; ') : undefined
}

function whyOf(faults: readonly RecordFault[]): string {
	return faults.map((fault) => `${fault.field}: ${fault.why}`).join('; ')
}

function isOfRun(params: { record: FactoryRecord; run: string }): boolean {
	return params.record.kind === HANDOFF_KIND && params.record.body.run === params.run
}

/** A fault of the note by the field of the caller's file; a path in a text names where a path goes. */
function refusalLineOf(fault: RecordFault): string {
	const line = fillMessage({
		template: HANDOFF_LINES.refused,
		values: {
			field: fault.field.slice(HANDOFF_BODY_FIELD.length),
			why: fault.why,
		},
	})
	const isPathInText = fault.why === REFUSAL_WHYS.publicText.replace('{label}', PATH_OR_LINK_LABEL)
	return isPathInText ? `${line}${HANDOFF_LINES.pathHint}` : line
}

/** The failure's line: what is said after the why follows what the call and a retry can still do. */
function failedOn(params: HandoffFailure): { failed: string } {
	const { why, ended, retries } = params
	const line = fillMessage({ template: HANDOFF_LINES.failed, values: { verb: STATION_VERB, why } })
	const after = [
		...(ended ? [] : [HANDOFF_LINES.notEnded]),
		...(retries ? [HANDOFF_LINES.again] : []),
	].join(', ')
	return { failed: after === '' ? line : `${line}; ${after}` }
}
