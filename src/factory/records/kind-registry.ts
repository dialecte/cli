/**
 * The forms of a kind schema: open at its root, `kind`, `kindVersion` and `visibility` one const each, a body closed
 * at every depth, no string that is neither constrained nor marked, no `oneOf` over objects.
 */
import { isRecord } from '../is-record.ts'
import { schemaShapeFaultsOf } from '../json-schema/schema-faults.ts'
import { refTargetOf } from '../json-schema/schema-ref.ts'
import envelopeSchema from './record-envelope.schema.json' with { type: 'json' }
import {
	ENVELOPE_LABEL,
	KIND_FORM_CAUSES,
	MARKED_DEFS,
	TEXT_DEF,
	BODY_POINTER,
	VISIBILITIES,
} from './records.constants.ts'

import type { JsonSchema, JsonSchemas } from '../json-schema/json-schema.types.ts'
import type {
	FormWalk,
	KindRegistry,
	KindRegistryFaultsParams,
	KindSchemaFaults,
	NewestKind,
	StringFaultsParams,
} from './records.types.ts'

/** The faults of every kind schema of a registry, against the forms a kind takes. */
export function kindRegistryFaultsOf(params: KindRegistryFaultsParams): KindSchemaFaults {
	const { registry } = params
	return Object.entries(registry).flatMap(function kindFaults([kind, versions]) {
		return Object.entries(versions).flatMap(function versionFaults([version, schema]) {
			return schemaFormFaultsOf({ kind, version: Number(version), schema })
		})
	})
}

/** The newest registered version of a kind and its schema; nothing for a kind the registry does not hold. */
export function newestKindOf(params: {
	registry: KindRegistry
	kind: string
}): NewestKind | undefined {
	const { registry, kind } = params
	const versions = Object.hasOwn(registry, kind) ? registry[kind] : undefined
	const numbers = Object.keys(versions ?? {}).map(Number)
	if (versions === undefined || numbers.length === 0) return undefined
	const version = Math.max(...numbers)
	return { version, schema: versions[version], label: `${kind}-${version}.schema.json` }
}

/** The string nodes of a schema that are neither constrained nor a marked def. */
export function stringFaultsOf(params: StringFaultsParams): KindSchemaFaults {
	const { label, schema } = params
	const walk = { label, root: schema, closed: false }
	const definitions = isRecord(schema.$defs) ? Object.entries(schema.$defs) : []
	return [
		...formFaultsOf({ ...walk, pointer: '', node: schema }),
		...definitions.flatMap(function definitionFaults([name, node]) {
			if (label === ENVELOPE_LABEL && name === TEXT_DEF) return []
			return formFaultsOf({ ...walk, pointer: `/$defs/${name}`, node })
		}),
	]
}

function schemaFormFaultsOf(params: {
	kind: string
	version: number
	schema: JsonSchema
}): KindSchemaFaults {
	const { kind, version, schema } = params
	const label = `${kind}-${version}.schema.json`
	const shapeFaults = schemaShapeFaultsOf({
		schemas: { [ENVELOPE_LABEL]: envelopeSchema, [label]: schema },
	})
	if (shapeFaults.length > 0) return shapeFaults
	const properties = isRecord(schema.properties) ? schema.properties : {}
	const faults: [boolean, string, string][] = [
		[schema.additionalProperties !== undefined, '/additionalProperties', KIND_FORM_CAUSES.root],
		[constOf(properties.kind) !== kind, '/properties/kind', KIND_FORM_CAUSES.kind],
		[
			constOf(properties.kindVersion) !== version,
			'/properties/kindVersion',
			KIND_FORM_CAUSES.kindVersion,
		],
		[
			!VISIBILITIES.includes(constOf(properties.visibility)),
			'/properties/visibility',
			KIND_FORM_CAUSES.visibility,
		],
		[!namesSubjectKinds(properties.subject), '/properties/subject', KIND_FORM_CAUSES.subject],
		[!isObjectNode(properties.body), BODY_POINTER, KIND_FORM_CAUSES.body],
	]
	const rootFaults = faults
		.filter(function isBroken([broken]) {
			return broken
		})
		.map(function formFault([, pointer, cause]) {
			return { schema: label, pointer, cause }
		})
	return [...rootFaults, ...stringFaultsOf({ label, schema }), ...bodyFaultsOf({ label, schema })]
}

/** The faults of closure only: the body and the defs, where an object that is open would take any string. */
function bodyFaultsOf(params: { label: string; schema: JsonSchema }): KindSchemaFaults {
	const { label, schema } = params
	const walk = { label, root: schema, closed: true }
	const properties = isRecord(schema.properties) ? schema.properties : {}
	const definitions = isRecord(schema.$defs) ? Object.entries(schema.$defs) : []
	return [
		...formFaultsOf({ ...walk, pointer: BODY_POINTER, node: properties.body }),
		...definitions.flatMap(function definitionFaults([name, node]) {
			return formFaultsOf({ ...walk, pointer: `/$defs/${name}`, node })
		}),
	]
}

/** The faults of a node and below it: of closure when `closed`, else of strings, `oneOf` and `$ref`. */
function formFaultsOf(params: FormWalk): KindSchemaFaults {
	const { node, pointer, label, closed } = params
	if (!isRecord(node)) return []
	if (typeof node.$ref === 'string') {
		if (closed || isAllowedRef(node.$ref)) return []
		return [{ schema: label, pointer, cause: KIND_FORM_CAUSES.ref }]
	}
	if (holdsObjectBranch({ node, label, root: params.root })) {
		if (closed) return []
		return [{ schema: label, pointer: `${pointer}/oneOf`, cause: KIND_FORM_CAUSES.oneOf }]
	}
	const causes = closed ? closureCausesOf({ node, pointer }) : stringCausesOf(node)
	const own = causes.map(function ownFault(cause) {
		return { schema: label, pointer, cause }
	})
	return [...own, ...childrenOf(params).flatMap(formFaultsOf)]
}

function closureCausesOf(params: { node: Record<string, unknown>; pointer: string }): string[] {
	const { node, pointer } = params
	if (!isObjectNode(node) || isClosed(node)) return []
	return [pointer === BODY_POINTER ? KIND_FORM_CAUSES.body : KIND_FORM_CAUSES.open]
}

function stringCausesOf(node: Record<string, unknown>): string[] {
	if (isBareString(node)) return [KIND_FORM_CAUSES.string]
	const isOpenList = typesOf(node).includes('array') && node.items === undefined
	return isOpenList ? [KIND_FORM_CAUSES.list] : []
}

/** The nodes below a node, each at its pointer. */
function childrenOf(params: FormWalk): FormWalk[] {
	const { node, pointer } = params
	if (!isRecord(node)) return []
	const properties = isRecord(node.properties) ? Object.entries(node.properties) : []
	const single = (['items', 'additionalProperties'] as const).map(function singleChild(keyword) {
		return { ...params, pointer: `${pointer}/${keyword}`, node: node[keyword] }
	})
	const listed = (['oneOf', 'allOf'] as const).flatMap(function listChildren(keyword) {
		const list = node[keyword]
		if (!Array.isArray(list)) return []
		return list.map(function listChild(child: unknown, index: number) {
			return { ...params, pointer: `${pointer}/${keyword}/${index}`, node: child }
		})
	})
	return [
		...properties.map(function propertyChild([name, child]) {
			return { ...params, pointer: `${pointer}/properties/${name}`, node: child }
		}),
		...single,
		...listed,
	]
}

/** A node that may hold a string with nothing to constrain it; a `pattern` binds only a node that names its type. */
function isBareString(node: Record<string, unknown>): boolean {
	const isConstrained = ['enum', 'const'].some(function isHeld(keyword) {
		return Object.hasOwn(node, keyword)
	})
	if (isConstrained || Array.isArray(node.oneOf)) return false
	const types = typesOf(node)
	if (types.length === 0) return !Array.isArray(node.allOf)
	return types.includes('string') && !Object.hasOwn(node, 'pattern')
}

function isAllowedRef(reference: string): boolean {
	return (
		reference.startsWith('#/$defs/') ||
		MARKED_DEFS.some(function isMark(def) {
			return reference === `${ENVELOPE_LABEL}#/$defs/${def}`
		})
	)
}

/** Whether a `oneOf` has a branch that may hold an object, its `$ref`s followed. */
function holdsObjectBranch(params: {
	node: Record<string, unknown>
	label: string
	root: JsonSchema
}): boolean {
	const { node, label, root } = params
	if (!Array.isArray(node.oneOf)) return false
	const schemas = { [label]: root, [ENVELOPE_LABEL]: envelopeSchema }
	return node.oneOf.some(function holdsObject(branch: unknown) {
		return leadsToObject({ node: branch, label, schemas })
	})
}

/**
 * Whether a node may hold an object: itself, what its `$ref` names, one of its `oneOf` or `allOf` parts, or an item
 * of its list. A `$ref` followed already is not followed again: a def that is a list of itself ends.
 */
function leadsToObject(params: {
	node: unknown
	label: string
	schemas: JsonSchemas
	followed?: ReadonlySet<string>
}): boolean {
	const { node, label, schemas, followed = new Set<string>() } = params
	if (!isRecord(node)) return false
	if (typeof node.$ref === 'string') {
		const key = `${label} ${node.$ref}`
		if (followed.has(key)) return false
		const target = refTargetOf({ reference: node.$ref, label, schemas })
		if (!target.found) throw new Error(target.cause)
		const beyond = new Set([...followed, key])
		return leadsToObject({
			node: target.at.node,
			label: target.at.label,
			schemas,
			followed: beyond,
		})
	}
	const parts = [node.oneOf, node.allOf].flatMap(function listOf(list): unknown[] {
		return Array.isArray(list) ? list : []
	})
	return (
		isObjectNode(node) ||
		[...parts, node.items].some(function holdsObject(part) {
			return leadsToObject({ node: part, label, schemas, followed })
		})
	)
}

function isObjectNode(node: unknown): boolean {
	if (!isRecord(node)) return false
	return typesOf(node).includes('object') || isRecord(node.properties)
}

function isClosed(node: Record<string, unknown>): boolean {
	return node.additionalProperties === false
}

function typesOf(node: Record<string, unknown>): unknown[] {
	const { type } = node
	if (type === undefined) return []
	return Array.isArray(type) ? type : [type]
}

function constOf(node: unknown): unknown {
	return isRecord(node) ? node.const : undefined
}

function namesSubjectKinds(subject: unknown): boolean {
	if (!isRecord(subject) || !isRecord(subject.properties)) return false
	const { kind } = subject.properties
	if (!isRecord(kind)) return false
	return Array.isArray(kind.enum) || typeof kind.const === 'string'
}
