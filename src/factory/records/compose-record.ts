/** A record is composed whole or refused: every fault of the draft at once, the values never told. */
import { isRecord } from '../is-record.ts'
import { faultLinesOf, schemaFaultsOf } from '../json-schema/schema-faults.ts'
import { newestKindOf } from './kind-registry.ts'
import { fieldTextOf, markedValuesOf } from './marked-values.ts'
import envelopeSchema from './record-envelope.schema.json' with { type: 'json' }
import { DRAFT_KEYS, ENVELOPE_LABEL, REFUSAL_WHYS } from './records.constants.ts'
import { declaredWordFaultsOf, referenceFaultsOf } from './reference-rule.ts'

import type { JsonSchema, SchemaValueFault } from '../json-schema/json-schema.types.ts'
import type {
	ComposeRecordParams,
	ComposeRecordResult,
	ContentFaultsParams,
	FactoryRecord,
	MarkedChecksParams,
	RecordFault,
	SchemaFaultsOfRecordParams,
} from './records.types.ts'

/** The whole record of a draft, or every fault of it; a record is never made in part. */
export function composeRecord(params: ComposeRecordParams): ComposeRecordResult {
	const { draft, registry, checks, repositories } = params
	const newest = newestKindOf({ registry, kind: draft.kind })
	const { stamp, kind, subject, author, parents, supersedes, body } = draft
	const record = {
		envelope: 1,
		id: stamp.id,
		kind,
		...(newest === undefined ? {} : { kindVersion: newest.version }),
		subject,
		author,
		writtenAt: stamp.writtenAt,
		parents,
		supersedes,
		...(newest === undefined ? {} : { visibility: visibilityOfKind(newest.schema) }),
		body,
	}
	const faults = [
		...draftKeyFaultsOf(draft),
		...shapeFaultsOf({ record, newest }),
		...onBehalfOfFaultsOf(author),
		...(newest === undefined
			? []
			: contentFaultsOf({ record, schema: newest.schema, checks, repositories })),
	]
	if (faults.length > 0) return { ok: false, faults: distinctFaultsOf(faults) }
	return { ok: true, record: record as FactoryRecord }
}

/** What a record's marked values may say: its public texts and paths, and the repositories it refers to. */
export function contentFaultsOf(params: ContentFaultsParams): RecordFault[] {
	const { record, schema, checks, repositories } = params
	return [
		...checkFaultsOf({ record, schema, checks }),
		...referenceFaultsOf({ record, schema, repositories }),
		...declaredWordFaultsOf({ record, schema, repositories }),
	]
}

/** The visibility a kind schema declares; unchecked, the registry rule holds it to one const. */
export function visibilityOfKind(schema: JsonSchema): unknown {
	const properties = isRecord(schema.properties) ? schema.properties : {}
	return isRecord(properties.visibility) ? properties.visibility.const : undefined
}

function draftKeyFaultsOf(draft: object): RecordFault[] {
	return Object.keys(draft)
		.filter(function isNotOfADraft(key) {
			return !DRAFT_KEYS.includes(key)
		})
		.map(function keyFault(key) {
			const why = key === 'visibility' ? REFUSAL_WHYS.visibilityInDraft : REFUSAL_WHYS.unknownKey
			return { field: key, why }
		})
}

/** The faults against the envelope and, for a known kind, its schema; an unknown kind is said instead. */
export function shapeFaultsOf(params: SchemaFaultsOfRecordParams): RecordFault[] {
	const { record, newest } = params
	const envelope: JsonSchema = envelopeSchema
	const envelopeFaults = schemaFaultsOf({
		value: record,
		schema: envelope,
		schemas: { [ENVELOPE_LABEL]: envelope },
	})
	if (newest === undefined) {
		const setByTheKind = ['kindVersion', 'visibility']
		return [
			{ field: 'kind', why: REFUSAL_WHYS.unknownKind },
			...recordFaultsOf(envelopeFaults).filter(function isOfTheDraft({ field }) {
				return !setByTheKind.includes(field)
			}),
		]
	}
	const { schema, label } = newest
	const schemas = { [ENVELOPE_LABEL]: envelope, [label]: schema }
	return recordFaultsOf([...envelopeFaults, ...schemaFaultsOf({ value: record, schema, schemas })])
}

/** Each schema fault by its field, with the words of its checker line. */
export function recordFaultsOf(faults: readonly SchemaValueFault[]): RecordFault[] {
	return faults.map(function recordFault(fault) {
		const [line] = faultLinesOf({ faults: [fault] })
		const field = fieldTextOf(fault.path)
		const separator = field.startsWith('[') || field === '' ? '' : '.'
		return { field, why: line.slice(`$${separator}${field}: `.length) }
	})
}

/** An agent writes on someone's behalf: the envelope rule the schema subset cannot say. */
export function onBehalfOfFaultsOf(author: unknown): RecordFault[] {
	if (!isRecord(author) || author.via === null || author.via === undefined) return []
	if (author.onBehalfOf !== undefined) return []
	return [{ field: 'author.onBehalfOf', why: REFUSAL_WHYS.onBehalfOfMissing }]
}

/** The marked texts and paths of a record that is not `local`, each through its check, fail closed. */
function checkFaultsOf(params: MarkedChecksParams): RecordFault[] {
	const { record, schema, checks } = params
	if (record.visibility === 'local') return []
	return (['text', 'path'] as const).flatMap(function defFaults(def) {
		return markedValuesOf({ record, schema, def }).flatMap(function valueFaults({ path, value }) {
			if (typeof value !== 'string') return []
			const why = refusalOfValue({ value, check: checks[def] })
			return why === undefined ? [] : [{ field: fieldTextOf(path), why }]
		})
	})
}

function refusalOfValue(params: {
	value: string
	check: (value: string) => string | undefined
}): string | undefined {
	const { value, check } = params
	try {
		const label = check(value)
		if (label === undefined) return undefined
		// a function, so that `$` in a label is not read as a replacement sign
		return REFUSAL_WHYS.publicText.replace('{label}', function labelText() {
			return label
		})
	} catch {
		return REFUSAL_WHYS.notChecked
	}
}

/** Each fault once: the envelope and a kind schema may fault one field the same way. */
export function distinctFaultsOf(faults: readonly RecordFault[]): RecordFault[] {
	const byText = new Map(
		faults.map(function keyed(fault) {
			return [`${fault.field}\n${fault.why}`, fault]
		}),
	)
	return [...byText.values()]
}
