/**
 * The faults of a value against a schema node whose schemas hold no schema fault. Depth first; at one value:
 * `oneOf` alone, otherwise `type` (a fault stops the value), `const`, `enum`, the value constraints, `items`, the
 * object's properties then its unknown keys, then each `allOf` part.
 */
import { isRecord } from '../is-record.ts'
import { PATTERN_FLAGS, TYPE_NAMES, VALUE_CONSTRAINT_KEYWORDS } from './json-schema.constants.ts'
import { childAt, refTargetOf } from './schema-ref.ts'

import type {
	JsonSchema,
	SchemaNodeAt,
	SchemaValueFault,
	TypeName,
	ValueConstraintKeyword,
	ValueWalkParams,
} from './json-schema.types.ts'

/** The faults of `value` against `at.node`, its `$ref`s followed. */
export function valueFaultsOf(params: ValueWalkParams): SchemaValueFault[] {
	const at = referencedNodeOf(params)
	const walk = { ...params, at }
	const { node } = at
	if (Array.isArray(node.oneOf)) return oneOfFaultsOf({ ...walk, branches: node.oneOf })
	const expected = typeNamesOf(node.type)
	const typed =
		expected.length === 0 ||
		expected.some(function holds(name) {
			return hasType({ value: params.value, name })
		})
	if (!typed) return [{ kind: 'type', path: params.path, expected }]
	return [
		...literalFaultsOf(walk),
		...VALUE_CONSTRAINT_KEYWORDS.flatMap(function constraintFaults(keyword) {
			return Object.hasOwn(node, keyword)
				? constraintFaultsOf({ ...walk, keyword, bound: node[keyword] })
				: []
		}),
		...itemFaultsOf(walk),
		...objectFaultsOf(walk),
		...partFaultsOf(walk),
	]
}

/** The node a chain of `$ref`s ends at; the node itself when it holds none. */
function referencedNodeOf(params: ValueWalkParams): SchemaNodeAt {
	const { at, schemas } = params
	const reference = at.node.$ref
	if (typeof reference !== 'string') return at
	const target = refTargetOf({ reference, label: at.label, schemas })
	if (!target.found) throw new Error(`${at.label}#${at.pointer}/$ref: ${target.cause}`)
	return referencedNodeOf({ ...params, at: target.at })
}

function oneOfFaultsOf(
	params: ValueWalkParams & { branches: readonly unknown[] },
): SchemaValueFault[] {
	const { at, branches, path } = params
	const matched = branches.filter(function holds(branch: unknown, index: number) {
		return (
			isRecord(branch) &&
			valueFaultsOf({ ...params, at: childAt({ at, segments: ['oneOf', index], node: branch }) })
				.length === 0
		)
	}).length
	return matched === 1 ? [] : [{ kind: 'one-of', path, matched }]
}

function literalFaultsOf(params: ValueWalkParams): SchemaValueFault[] {
	const { value, at, path } = params
	const { node } = at
	const constFaults: SchemaValueFault[] =
		Object.hasOwn(node, 'const') && !isJsonEqual({ left: value, right: node.const })
			? [{ kind: 'const', path, value: node.const }]
			: []
	const values = node.enum
	const enumFaults: SchemaValueFault[] =
		Array.isArray(values) &&
		!values.some(function equalsValue(member: unknown) {
			return isJsonEqual({ left: value, right: member })
		})
			? [{ kind: 'enum', path, values }]
			: []
	return [...constFaults, ...enumFaults]
}

function constraintFaultsOf(
	params: ValueWalkParams & { keyword: ValueConstraintKeyword; bound: unknown },
): SchemaValueFault[] {
	const { value, path, keyword, bound } = params
	switch (keyword) {
		case 'minItems':
			return Array.isArray(value) && typeof bound === 'number' && value.length < bound
				? [{ kind: 'value', path, constraint: keyword, limit: bound }]
				: []
		case 'maxItems':
			return Array.isArray(value) && typeof bound === 'number' && value.length > bound
				? [{ kind: 'value', path, constraint: keyword, limit: bound }]
				: []
		case 'minLength':
			return typeof value === 'string' && typeof bound === 'number' && [...value].length < bound
				? [{ kind: 'value', path, constraint: keyword, limit: bound }]
				: []
		case 'minProperties':
			return isRecord(value) && typeof bound === 'number' && Object.keys(value).length < bound
				? [{ kind: 'value', path, constraint: keyword, limit: bound }]
				: []
		case 'minimum':
			return typeof value === 'number' && typeof bound === 'number' && value < bound
				? [{ kind: 'value', path, constraint: keyword, limit: bound }]
				: []
		case 'pattern':
			return typeof value === 'string' &&
				typeof bound === 'string' &&
				!new RegExp(bound, PATTERN_FLAGS).test(value)
				? [{ kind: 'value', path, constraint: keyword }]
				: []
		case 'dependentRequired':
			return isRecord(value) && isRecord(bound)
				? dependentFaultsOf({ value, path, dependents: bound })
				: []
	}
}

function dependentFaultsOf(params: {
	value: Readonly<Record<string, unknown>>
	path: ValueWalkParams['path']
	dependents: Readonly<Record<string, unknown>>
}): SchemaValueFault[] {
	const { value, path, dependents } = params
	return Object.entries(dependents).flatMap(function keyFaults([key, names]) {
		if (!Object.hasOwn(value, key) || !Array.isArray(names)) return []
		return names.flatMap(function dependentFault(dependent: unknown): SchemaValueFault[] {
			return typeof dependent === 'string' && !Object.hasOwn(value, dependent)
				? [{ kind: 'value', path, constraint: 'dependentRequired', key, dependent }]
				: []
		})
	})
}

function itemFaultsOf(params: ValueWalkParams): SchemaValueFault[] {
	const { value, at, path } = params
	const items = at.node.items
	if (!Array.isArray(value) || !isRecord(items)) return []
	const itemsAt = childAt({ at, segments: ['items'], node: items })
	return value.flatMap(function itemFaults(item: unknown, index: number) {
		return valueFaultsOf({ ...params, value: item, at: itemsAt, path: [...path, index] })
	})
}

/** Each listed property in schema order (a missing required one at its place), required names with no entry, unknown keys. */
function objectFaultsOf(params: ValueWalkParams): SchemaValueFault[] {
	const { value, at, path } = params
	if (!isRecord(value)) return []
	const properties: JsonSchema = isRecord(at.node.properties) ? at.node.properties : {}
	const required = Array.isArray(at.node.required) ? at.node.required : []
	const listed = Object.entries(properties).flatMap(function propertyFaults([
		key,
		schema,
	]): SchemaValueFault[] {
		if (!isRecord(schema)) return []
		if (Object.hasOwn(value, key))
			return valueFaultsOf({
				...params,
				value: value[key],
				at: childAt({ at, segments: ['properties', key], node: schema }),
				path: [...path, key],
			})
		return required.includes(key) ? [{ kind: 'missing', path: [...path, key], schema }] : []
	})
	const unlisted = required.flatMap(function unlistedFault(key: unknown): SchemaValueFault[] {
		return typeof key === 'string' && !Object.hasOwn(properties, key) && !Object.hasOwn(value, key)
			? [{ kind: 'missing', path: [...path, key] }]
			: []
	})
	return [...listed, ...unlisted, ...extraFaultsOf({ ...params, value, properties })]
}

/** The keys outside `properties`, in code-unit order: unknown under `additionalProperties: false`, judged by a schema. */
function extraFaultsOf(
	params: ValueWalkParams & { value: Readonly<Record<string, unknown>>; properties: JsonSchema },
): SchemaValueFault[] {
	const { value, at, path, properties } = params
	const additional = at.node.additionalProperties
	if (additional !== false && !isRecord(additional)) return []
	const extras = Object.keys(value)
		.sort()
		.filter(function isExtra(key) {
			return !Object.hasOwn(properties, key)
		})
	return extras.flatMap(function extraFaults(key): SchemaValueFault[] {
		if (!isRecord(additional)) return [{ kind: 'unknown-key', path: [...path, key] }]
		return valueFaultsOf({
			...params,
			value: value[key],
			at: childAt({ at, segments: ['additionalProperties'], node: additional }),
			path: [...path, key],
		})
	})
}

function partFaultsOf(params: ValueWalkParams): SchemaValueFault[] {
	const { at } = params
	const parts = at.node.allOf
	if (!Array.isArray(parts)) return []
	return parts.flatMap(function partFaults(part: unknown, index: number) {
		return isRecord(part)
			? valueFaultsOf({ ...params, at: childAt({ at, segments: ['allOf', index], node: part }) })
			: []
	})
}

function typeNamesOf(type: unknown): TypeName[] {
	const names: readonly unknown[] = Array.isArray(type) ? type : type === undefined ? [] : [type]
	return names.flatMap(function knownNames(name) {
		return TYPE_NAMES.filter(function isName(known) {
			return known === name
		})
	})
}

function hasType(params: { value: unknown; name: TypeName }): boolean {
	const { value, name } = params
	switch (name) {
		case 'array':
			return Array.isArray(value)
		case 'null':
			return value === null
		case 'integer':
			return Number.isInteger(value)
		case 'object':
			return isRecord(value)
		default:
			return typeof value === name
	}
}

/** Whether two JSON values are equal: objects by their key sets, whatever the key order. */
function isJsonEqual(params: { left: unknown; right: unknown }): boolean {
	const { left, right } = params
	if (Array.isArray(left) && Array.isArray(right))
		return (
			left.length === right.length &&
			left.every(function equalsItem(item: unknown, index: number) {
				return isJsonEqual({ left: item, right: right[index] })
			})
		)
	if (isRecord(left) && isRecord(right)) {
		const keys = Object.keys(left)
		return (
			keys.length === Object.keys(right).length &&
			keys.every(function equalsEntry(key) {
				return Object.hasOwn(right, key) && isJsonEqual({ left: left[key], right: right[key] })
			})
		)
	}
	return left === right
}
