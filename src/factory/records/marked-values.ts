import { isRecord } from '../is-record.ts'
import { refTargetOf } from '../json-schema/schema-ref.ts'
import envelopeSchema from './record-envelope.schema.json' with { type: 'json' }
import { ENVELOPE_LABEL, KIND_LABEL } from './records.constants.ts'

import type { MarkedValue, MarkedValuesParams, MarkWalk } from './records.types.ts'

/** Each value of a record that its schema marks with the def, with its path. */
export function markedValuesOf(params: MarkedValuesParams): readonly MarkedValue[] {
	const { record, schema, def } = params
	const label = KIND_LABEL
	const schemas = { [label]: schema, [ENVELOPE_LABEL]: envelopeSchema }
	return marksOf({ value: record, node: schema, label, schemas, def, path: [] })
}

function marksOf(params: MarkWalk): MarkedValue[] {
	const { value, node, label, schemas, def, path } = params
	if (!isRecord(node) || value === undefined || value === null) return []
	if (typeof node.$ref === 'string') {
		const target = refTargetOf({ reference: node.$ref, label, schemas })
		if (!target.found) throw new Error(target.cause)
		const { at } = target
		if (at.label === ENVELOPE_LABEL && at.pointer === `/$defs/${def}`) return [{ path, value }]
		return marksOf({ ...params, node: at.node, label: at.label })
	}
	const parts = [node.allOf, node.oneOf].flatMap(function listOf(list): unknown[] {
		return Array.isArray(list) ? list : []
	})
	return [
		...itemMarksOf(params),
		...propertyMarksOf(params),
		...parts.flatMap(function partMarks(part) {
			return marksOf({ ...params, node: part })
		}),
	]
}

function itemMarksOf(params: MarkWalk): MarkedValue[] {
	const { value, node, path } = params
	if (!isRecord(node) || !Array.isArray(value)) return []
	return value.flatMap(function itemMarks(item: unknown, index: number) {
		return marksOf({ ...params, value: item, node: node.items, path: [...path, index] })
	})
}

/** The dotted name of a path: `body.items[1].text`. */
export function fieldTextOf(path: MarkedValue['path']): string {
	return path.reduce<string>(function joined(text, segment) {
		if (typeof segment === 'number') return `${text}[${segment}]`
		return text === '' ? segment : `${text}.${segment}`
	}, '')
}

/** The listed properties in schema order, then the other keys under an `additionalProperties` schema. */
function propertyMarksOf(params: MarkWalk): MarkedValue[] {
	const { value, node, path } = params
	if (!isRecord(node) || !isRecord(value)) return []
	const properties = isRecord(node.properties) ? node.properties : {}
	const listed = Object.keys(properties).filter(function isHeld(key) {
		return Object.hasOwn(value, key)
	})
	const others = Object.keys(value).filter(function isOther(key) {
		return !Object.hasOwn(properties, key)
	})
	return [
		...listed.flatMap(function listedMarks(key) {
			return marksOf({ ...params, value: value[key], node: properties[key], path: [...path, key] })
		}),
		...others.flatMap(function otherMarks(key) {
			const additional = node.additionalProperties
			return marksOf({ ...params, value: value[key], node: additional, path: [...path, key] })
		}),
	]
}
