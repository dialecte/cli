/**
 * The two readers of stored records, in the order position, parents, id: the display reader answers each record or a
 * card for it; the judging reader refuses what it cannot understand of the kinds it reads and leaves the others out.
 */
import { isRecord } from '../is-record.ts'
import { schemaFaultsOf } from '../json-schema/schema-faults.ts'
import { distinctFaultsOf, onBehalfOfFaultsOf, recordFaultsOf } from './compose-record.ts'
import { newestKindOf } from './kind-registry.ts'
import envelopeSchema from './record-envelope.schema.json' with { type: 'json' }
import { inRecordOrder } from './record-order.ts'
import { ENVELOPE_LABEL, RECORD_PATH_PATTERN, REFUSAL_WHYS } from './records.constants.ts'
import { referenceFaultsOf } from './reference-rule.ts'

import type { JsonSchema, JsonSchemas } from '../json-schema/json-schema.types.ts'
import type {
	DisplayEntry,
	DisplayReadParams,
	FactoryRecord,
	JudgeFault,
	JudgeReadParams,
	JudgeReadResult,
	Reading,
	ReadingParams,
	RecordFault,
} from './records.types.ts'

/** Each stored record, or a card for what this cli does not know. */
export function readForDisplay(params: DisplayReadParams): readonly DisplayEntry[] {
	const readings = readingsOf(params)
	const superseded = supersededIn(readings)
	return readings.map(function entryOf(reading): DisplayEntry {
		const isSuperseded = superseded.has(reading)
		if (reading.state === 'record')
			return { type: 'record', record: reading.record, superseded: isSuperseded }
		return {
			type: 'card',
			card: reading.state,
			kind: reading.kind,
			id: reading.id,
			head: reading.state === 'damaged' ? null : reading.head,
			faults: reading.state === 'damaged' ? reading.faults : [],
			superseded: isSuperseded,
		}
	})
}

/** The records of the kinds a judge reads, or what it cannot understand of them. */
export function readForJudge(params: JudgeReadParams): JudgeReadResult {
	const { registry, reads } = params
	const readings = readingsOf(params)
	const unknownReads = reads.some(function isUnknown(kind) {
		return newestKindOf({ registry, kind }) === undefined
	})
	const faults = [
		...(unknownReads ? [{ id: '', field: 'reads', why: REFUSAL_WHYS.unknownKind }] : []),
		...readings.flatMap(function faultsOfReading(reading) {
			return judgeFaultsOf({ ...params, reading })
		}),
	]
	if (faults.length > 0) return { ok: false, faults }
	const accepted = readings.filter(function isRead(reading): reading is Extract<
		Reading,
		{ state: 'record' }
	> {
		return reading.state === 'record' && reads.includes(reading.kind)
	})
	const superseded = supersededIn(accepted)
	const records = accepted.map(function judged(reading) {
		return { record: reading.record, superseded: superseded.has(reading) }
	})
	return { ok: true, records }
}

/** A newer envelope and a path that is no record's are refused whatever the judge reads. */
function judgeFaultsOf(params: JudgeReadParams & { reading: Reading }): JudgeFault[] {
	const { reading, reads, repositories } = params
	const { id, kind } = reading
	const isOfEveryJudge = kind === '' || (reading.state === 'newer' && reading.field === 'envelope')
	if (!isOfEveryJudge && !reads.includes(kind)) return []
	return faultsOfState({ reading, repositories }).map(function named(fault) {
		return { id, ...fault }
	})
}

function faultsOfState(params: {
	reading: Reading
	repositories: JudgeReadParams['repositories']
}): readonly RecordFault[] {
	const { reading, repositories } = params
	switch (reading.state) {
		case 'newer':
			return [{ field: reading.field, why: REFUSAL_WHYS.newer }]
		case 'damaged':
			return reading.faults
		case 'record':
			return referenceFaultsOf({ record: reading.record, schema: reading.schema, repositories })
		case 'unknown-kind':
			return []
	}
}

/** The records a later one names in `supersedes`. */
function supersededIn(readings: readonly Reading[]): ReadonlySet<Reading> {
	return new Set(
		readings.filter(function isNamedLater(reading, index) {
			return readings.slice(index + 1).some(function namesIt(later) {
				return later.supersedes.includes(reading.id)
			})
		}),
	)
}

function readingsOf(params: DisplayReadParams): Reading[] {
	const { records, registry } = params
	return inRecordOrder({
		records: records.map(function readingFor(stored) {
			return readingOf({ stored, registry })
		}),
	})
}

function readingOf(params: ReadingParams): Reading {
	const { stored, registry } = params
	const { position, path, value } = stored
	const [, kind, , id] = RECORD_PATH_PATTERN.exec(path) ?? []
	if (kind === undefined || id === undefined) {
		const faults = [{ field: 'path', why: REFUSAL_WHYS.notRecordPath }]
		const unread = { position, id: '', kind: '', parents: [], supersedes: [] }
		return { ...unread, state: 'damaged', faults }
	}
	const held = isRecord(value) ? value : {}
	const at = { position, id, kind }
	const unread = { ...at, parents: [], supersedes: [] }
	if (typeof held.envelope === 'number' && held.envelope > 1)
		return { ...unread, state: 'newer', field: 'envelope', head: null }
	const envelopeFaults = [
		...knownFaultsOf({ value, label: ENVELOPE_LABEL, schema: envelopeSchema, schemas: {} }),
		...onBehalfOfFaultsOf(held.author),
	]
	const newest = newestKindOf({ registry, kind })
	const version = held.kindVersion
	const isNewer = newest !== undefined && typeof version === 'number' && version > newest.version
	const schema =
		newest !== undefined && typeof version === 'number' ? registry[kind][version] : undefined
	const faults = distinctFaultsOf([
		...envelopeFaults,
		...(schema === undefined
			? []
			: knownFaultsOf({
					value,
					label: `${kind}-${String(version)}.schema.json`,
					schema,
					schemas: { [ENVELOPE_LABEL]: envelopeSchema },
				})),
	])
	if (faults.length > 0) return { ...unread, state: 'damaged', faults }
	// the envelope holds: the fields below are of its forms
	const record = value as FactoryRecord
	const { parents, supersedes, subject, author, writtenAt } = record
	const read = { ...at, parents, supersedes }
	const head = { subject, author, writtenAt }
	if (newest === undefined) return { ...read, state: 'unknown-kind', head }
	if (isNewer) return { ...read, state: 'newer', field: 'kindVersion', head }
	if (schema === undefined)
		return {
			...unread,
			state: 'damaged',
			faults: [{ field: 'kindVersion', why: REFUSAL_WHYS.noSchema }],
		}
	return { ...read, state: 'record', record, schema }
}

/** The faults against one schema, the unknown keys left out: a field a newer cli added changes no meaning. */
function knownFaultsOf(params: {
	value: unknown
	label: string
	schema: JsonSchema
	schemas: JsonSchemas
}): RecordFault[] {
	const { value, label, schema, schemas } = params
	const faults = schemaFaultsOf({ value, schema, schemas: { ...schemas, [label]: schema } })
	return recordFaultsOf(
		faults.filter(function isOfAKnownKey(fault) {
			return fault.kind !== 'unknown-key'
		}),
	)
}
