/**
 * The faults of one schema node and of every node below it: keywords outside the subset, keyword values of the
 * wrong form, `$ref`s that name nothing or that loop back to the same value, and keywords beside `$ref` or `oneOf`.
 */
import { isRecord } from '../is-record.ts'
import {
	ANCHOR_KEYWORDS,
	ANNOTATION_KEYWORDS,
	COUNT_KEYWORDS,
	PATTERN_FLAGS,
	ROOT_KEYWORDS,
	SCHEMA_KEYWORDS,
	TYPE_NAMES,
} from './json-schema.constants.ts'
import { childAt, nodeKeyOf, refTargetOf } from './schema-ref.ts'

import type {
	AnchorKeyword,
	KeywordShapeParams,
	NodeAtParams,
	NodeShapeParams,
	SchemaFault,
	SchemaNodeAt,
} from './json-schema.types.ts'

/** The faults of `at.node` and of every node below it, in the node's key order, depth first. */
export function nodeShapeFaultsOf(params: NodeShapeParams): SchemaFault[] {
	const { at } = params
	const anchor = ANCHOR_KEYWORDS.find(function holdsAnchor(keyword) {
		return Object.hasOwn(at.node, keyword)
	})
	return Object.entries(at.node).flatMap(function keywordFaults([keyword, value]) {
		return keywordFaultsOf({ ...params, keyword, value, anchor })
	})
}

function keywordFaultsOf(
	params: KeywordShapeParams & { anchor: AnchorKeyword | undefined },
): SchemaFault[] {
	const { keyword, isRoot, anchor } = params
	if (!isOneOf({ list: SCHEMA_KEYWORDS, word: keyword }))
		return [faultAt({ ...params, cause: `unsupported keyword ${keyword}` })]
	if (!isRoot && isOneOf({ list: ROOT_KEYWORDS, word: keyword }))
		return [faultAt({ ...params, cause: `${keyword} stands only at a schema's root` })]
	if (
		anchor !== undefined &&
		keyword !== anchor &&
		!isOneOf({ list: ANNOTATION_KEYWORDS, word: keyword })
	)
		if (!(isRoot && isOneOf({ list: ROOT_KEYWORDS, word: keyword })))
			return [faultAt({ ...params, cause: `${keyword} may not stand beside ${anchor}` })]
	return keywordFormFaultsOf(params)
}

function keywordFormFaultsOf(params: KeywordShapeParams): SchemaFault[] {
	const { keyword, value } = params
	switch (keyword) {
		case '$schema':
		case '$id':
		case '$comment':
		case 'title':
		case 'description':
			return typeof value === 'string'
				? []
				: [faultAt({ ...params, cause: `${keyword} is not a string` })]
		case 'type':
			return typeFaultsOf(params)
		case 'enum':
			return Array.isArray(value) && value.length > 0
				? []
				: [faultAt({ ...params, cause: 'enum is not a non-empty array' })]
		case 'const':
			return []
		case 'required':
			return isStringList(value)
				? []
				: [faultAt({ ...params, cause: 'required is not an array of names' })]
		case 'properties':
		case '$defs':
			return schemaMapFaultsOf(params)
		case 'additionalProperties':
			return additionalPropertiesFaultsOf(params)
		case 'items':
			return isRecord(value)
				? childFaultsOf({ ...params, segments: [keyword], node: value })
				: [faultAt({ ...params, cause: 'items is not a schema object' })]
		case 'oneOf':
		case 'allOf':
			return schemaListFaultsOf(params)
		case 'minimum':
			return typeof value === 'number' && Number.isFinite(value)
				? []
				: [faultAt({ ...params, cause: 'minimum is not a number' })]
		case 'pattern':
			return patternFaultsOf(params)
		case 'dependentRequired':
			return dependentRequiredFaultsOf(params)
		case '$ref':
			return refFaultsOf(params)
		default:
			return isOneOf({ list: COUNT_KEYWORDS, word: keyword }) && !isCount(value)
				? [faultAt({ ...params, cause: `${keyword} is not a non-negative whole number` })]
				: []
	}
}

function typeFaultsOf(params: KeywordShapeParams): SchemaFault[] {
	const { value } = params
	const names = Array.isArray(value) ? value : [value]
	const known = names.every(function isTypeName(name) {
		return typeof name === 'string' && isOneOf({ list: TYPE_NAMES, word: name })
	})
	if (names.length === 0 || !known)
		return [
			faultAt({
				...params,
				cause: `type is not one of ${TYPE_NAMES.join(', ')}, or an array of them`,
			}),
		]
	if (new Set(names).size !== names.length)
		return [faultAt({ ...params, cause: 'type names a type twice' })]
	return []
}

function schemaMapFaultsOf(params: KeywordShapeParams): SchemaFault[] {
	const { keyword, value } = params
	if (!isRecord(value)) return [faultAt({ ...params, cause: `${keyword} is not an object` })]
	return Object.entries(value).flatMap(function entryFaults([name, entry]) {
		if (isRecord(entry)) return childFaultsOf({ ...params, segments: [keyword, name], node: entry })
		return [
			faultAt({
				...params,
				segments: [keyword, name],
				cause: `${keyword} entry ${name} is not a schema object`,
			}),
		]
	})
}

function schemaListFaultsOf(params: KeywordShapeParams): SchemaFault[] {
	const { keyword, value } = params
	if (!Array.isArray(value) || value.length === 0)
		return [faultAt({ ...params, cause: `${keyword} is not a non-empty array` })]
	return value.flatMap(function entryFaults(entry: unknown, index: number) {
		if (isRecord(entry))
			return childFaultsOf({ ...params, segments: [keyword, index], node: entry })
		return [
			faultAt({
				...params,
				segments: [keyword, index],
				cause: `${keyword} entry ${index} is not a schema object`,
			}),
		]
	})
}

function additionalPropertiesFaultsOf(params: KeywordShapeParams): SchemaFault[] {
	const { keyword, value, at } = params
	if (typeof value === 'boolean') return []
	if (!isRecord(value))
		return [
			faultAt({ ...params, cause: 'additionalProperties is not a boolean or a schema object' }),
		]
	const properties = at.node.properties
	const beside =
		isRecord(properties) && Object.keys(properties).length > 0
			? [
					faultAt({
						...params,
						cause: 'additionalProperties is a schema beside non-empty properties',
					}),
				]
			: []
	return [...beside, ...childFaultsOf({ ...params, segments: [keyword], node: value })]
}

function patternFaultsOf(params: KeywordShapeParams): SchemaFault[] {
	const { value } = params
	if (typeof value !== 'string') return [faultAt({ ...params, cause: 'pattern is not a string' })]
	try {
		new RegExp(value, PATTERN_FLAGS)
		return []
	} catch {
		return [faultAt({ ...params, cause: 'pattern is not a valid regular expression' })]
	}
}

function dependentRequiredFaultsOf(params: KeywordShapeParams): SchemaFault[] {
	const { value } = params
	const valid = isRecord(value) && Object.values(value).every(isStringList)
	return valid
		? []
		: [faultAt({ ...params, cause: 'dependentRequired is not an object of name arrays' })]
}

function refFaultsOf(params: KeywordShapeParams): SchemaFault[] {
	const { value, at, schemas } = params
	if (typeof value !== 'string') return [faultAt({ ...params, cause: '$ref is not a string' })]
	const target = refTargetOf({ reference: value, label: at.label, schemas })
	if (!target.found) return [faultAt({ ...params, cause: target.cause })]
	const cycle = sameValueCycleOf({ start: at, current: at, trail: [], schemas })
	if (cycle === undefined || !isCycleReporter({ at, cycle })) return []
	const names = [at, ...cycle].map(nodeKeyOf).join(' -> ')
	return [faultAt({ ...params, cause: `$ref cycle with no object between: ${names}` })]
}

/**
 * The nodes after `start` on a path that comes back to it while staying on one value (through `$ref`, `oneOf` and
 * `allOf`, never into a property or an item); none when no such path exists.
 */
function sameValueCycleOf(params: {
	start: SchemaNodeAt
	current: SchemaNodeAt
	trail: readonly SchemaNodeAt[]
	schemas: NodeAtParams['schemas']
}): readonly SchemaNodeAt[] | undefined {
	const { start, current, trail, schemas } = params
	const startKey = nodeKeyOf(start)
	for (const next of sameValueTargetsOf({ at: current, schemas })) {
		if (nodeKeyOf(next) === startKey) return trail
		const visited = trail.some(function isNext(node) {
			return nodeKeyOf(node) === nodeKeyOf(next)
		})
		if (visited) continue
		const cycle = sameValueCycleOf({ start, current: next, trail: [...trail, next], schemas })
		if (cycle !== undefined) return cycle
	}
	return undefined
}

/** The nodes that judge the same value as `at`: its `$ref` target, its `oneOf` branches, its `allOf` parts. */
function sameValueTargetsOf(params: NodeAtParams): SchemaNodeAt[] {
	const { at, schemas } = params
	const reference = at.node.$ref
	const target =
		typeof reference === 'string' ? refTargetOf({ reference, label: at.label, schemas }) : undefined
	const referenced = target?.found === true ? [target.at] : []
	const parts = (['oneOf', 'allOf'] as const).flatMap(function partsOf(keyword) {
		const list = at.node[keyword]
		if (!Array.isArray(list)) return []
		return list.flatMap(function partAt(part: unknown, index: number) {
			return isRecord(part) ? [childAt({ at, segments: [keyword, index], node: part })] : []
		})
	})
	return [...referenced, ...parts]
}

/** A cycle is reported once: at the `$ref` node of the cycle whose name sorts first. */
function isCycleReporter(params: { at: SchemaNodeAt; cycle: readonly SchemaNodeAt[] }): boolean {
	const { at, cycle } = params
	const atKey = nodeKeyOf(at)
	return cycle.every(function sortsAfter(node) {
		return typeof node.node.$ref !== 'string' || nodeKeyOf(node) >= atKey
	})
}

function childFaultsOf(
	params: KeywordShapeParams & {
		segments: readonly (string | number)[]
		node: SchemaNodeAt['node']
	},
): SchemaFault[] {
	const { at, segments, node, schemas } = params
	return nodeShapeFaultsOf({ at: childAt({ at, segments, node }), isRoot: false, schemas })
}

/** The fault at the keyword below `at`, or at the given segments below it (an entry of the keyword). */
function faultAt(
	params: KeywordShapeParams & { segments?: readonly (string | number)[]; cause: string },
): SchemaFault {
	const { at, keyword, segments = [keyword], cause } = params
	return { schema: at.label, pointer: childAt({ at, segments, node: at.node }).pointer, cause }
}

function isOneOf(params: { list: readonly string[]; word: string }): boolean {
	return params.list.includes(params.word)
}

function isStringList(value: unknown): boolean {
	return (
		Array.isArray(value) &&
		value.every(function isName(entry) {
			return typeof entry === 'string'
		})
	)
}

function isCount(value: unknown): boolean {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0
}
