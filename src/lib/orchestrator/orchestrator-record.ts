/**
 * The one reader of the orchestrator's JSON records (`state.json`, a log line): the text parsed, then judged by the
 * record's schema; the first fault becomes the `OrchestratorFault` the record's readers have always thrown.
 */
import { isRecord } from '../../factory/is-record.ts'
import { schemaFaultsOf } from '../../factory/json-schema/schema-faults.ts'
import { refTargetOf } from '../../factory/json-schema/schema-ref.ts'
import { OrchestratorFault } from './orchestrator-fault.ts'
import {
	ORCHESTRATOR_ANY_VALUE_TEXT,
	ORCHESTRATOR_VERSION_FIELD,
} from './orchestrator-record.constants.ts'

import type { SchemaValueFault } from '../../factory/json-schema/json-schema.types.ts'
import type {
	ExpectedTextParams,
	ReadOrchestratorRecordParams,
	RecordFaultParams,
} from './orchestrator-record.types.ts'

/**
 * The value of a JSON text read against its schema, or the `OrchestratorFault` of the first fault (code, field and
 * message as the record reader's table gives them). `Value` is the type the schema describes.
 */
export function readOrchestratorRecord<Value>(params: ReadOrchestratorRecordParams): Value {
	const { schema, schemas, root } = params
	const document = parsedJsonOf({ text: params.text })
	const label = labelOf({ schema, schemas })
	const [fault] = schemaFaultsOf({ value: document, schema, schemas })
	if (fault !== undefined) throw recordFaultOf({ fault, document, label, schemas, root })
	// the schema judged the document whole: it is the value the schema describes
	return document as Value
}

function parsedJsonOf(params: { text: string }): unknown {
	try {
		return JSON.parse(params.text)
	} catch (error) {
		if (error instanceof SyntaxError)
			throw new OrchestratorFault({ code: 'not-json', message: 'invalid JSON' })
		throw error
	}
}

function labelOf(params: Pick<ReadOrchestratorRecordParams, 'schema' | 'schemas'>): string {
	const { schema, schemas } = params
	const label = Object.keys(schemas).find(function isRecordSchema(key) {
		return schemas[key] === schema
	})
	if (label === undefined) throw new Error('the record schema is not one of the given schemas')
	return label
}

/** The fault of the record's first value fault, by the record reader's table. */
function recordFaultOf(params: RecordFaultParams): OrchestratorFault {
	const { fault, document, root } = params
	const [first, ...rest] = fault.path
	if (first === ORCHESTRATOR_VERSION_FIELD && rest.length === 0 && fault.kind !== 'missing')
		return new OrchestratorFault({
			code: 'unknown-schema',
			field: ORCHESTRATOR_VERSION_FIELD,
			message: `${ORCHESTRATOR_VERSION_FIELD}: unknown version ${String(isRecord(document) ? document[first] : undefined)}`,
		})
	if (fault.kind === 'unknown-key') return unknownFieldFaultOf({ fault, root })
	const field = fault.path.length === 0 ? root : pathTextOf({ path: fault.path })
	return new OrchestratorFault({
		code: fault.kind === 'missing' ? 'missing-field' : 'invalid-value',
		field,
		message: `${field}: expected ${expectedTextOf(params)}`,
	})
}

function unknownFieldFaultOf(params: {
	fault: Extract<SchemaValueFault, { kind: 'unknown-key' }>
	root: string
}): OrchestratorFault {
	const { fault, root } = params
	const parent = fault.path.slice(0, -1)
	const key = String(fault.path.at(-1))
	const parentText = pathTextOf({ path: parent })
	return new OrchestratorFault({
		code: 'unknown-field',
		field: parent.length === 0 ? key : `${parentText}.${key}`,
		message: `${parent.length === 0 ? root : parentText}: unknown field "${key}"`,
	})
}

/** `lanes[0].mode`: the first key bare, then `.key` and `[index]`. */
function pathTextOf(params: { path: SchemaValueFault['path'] }): string {
	return params.path
		.map(function segmentText(segment, index) {
			if (typeof segment === 'number') return `[${String(segment)}]`
			return index === 0 ? segment : `.${segment}`
		})
		.join('')
}

/** What the value at the fault should have been, from the fault's own fields. */
function expectedTextOf(params: RecordFaultParams): string {
	const { fault, label, schemas } = params
	switch (fault.kind) {
		case 'missing':
			return fault.schema === undefined
				? ORCHESTRATOR_ANY_VALUE_TEXT
				: nodeExpectedTextOf({ node: fault.schema, label, schemas })
		case 'type':
			return joinedOf({ words: fault.expected })
		case 'enum':
			return joinedOf({ words: fault.values.map(valueTextOf) })
		case 'const':
			return valueTextOf(fault.value)
		case 'one-of':
			return fault.matched === 0 ? 'one of its forms' : 'exactly one of its forms'
		case 'unknown-key':
			return ORCHESTRATOR_ANY_VALUE_TEXT
		case 'value':
			return constraintTextOf({ fault })
	}
}

/** The first of the node's const, enum, `$ref` (the `<what>` of the node it names) and type. */
function nodeExpectedTextOf(params: ExpectedTextParams): string {
	const { node, label, schemas } = params
	if (Object.hasOwn(node, 'const')) return valueTextOf(node.const)
	if (Array.isArray(node.enum)) return joinedOf({ words: node.enum.map(valueTextOf) })
	if (typeof node.$ref === 'string') {
		const target = refTargetOf({ reference: node.$ref, label, schemas })
		return target.found
			? nodeExpectedTextOf({ node: target.at.node, label: target.at.label, schemas })
			: ORCHESTRATOR_ANY_VALUE_TEXT
	}
	const types: readonly unknown[] = Array.isArray(node.type) ? node.type : [node.type]
	const names = types.filter(function isName(type): type is string {
		return typeof type === 'string'
	})
	return names.length === 0 ? ORCHESTRATOR_ANY_VALUE_TEXT : joinedOf({ words: names })
}

/** `item` at one, `items` otherwise. */
function itemsOf(params: { count: unknown }): string {
	return params.count === 1 ? 'item' : 'items'
}

function constraintTextOf(params: { fault: Extract<SchemaValueFault, { kind: 'value' }> }): string {
	const { fault } = params
	switch (fault.constraint) {
		case 'minItems':
			return `at least ${String(fault.limit)} ${itemsOf({ count: fault.limit })}`
		case 'maxItems':
			return `at most ${String(fault.limit)} ${itemsOf({ count: fault.limit })}`
		case 'minimum':
			return `at least ${String(fault.limit)}`
		case 'minLength':
			return `at least ${String(fault.limit)} characters`
		case 'minProperties':
			return `at least ${String(fault.limit)} keys`
		case 'pattern':
			return 'a text matching its pattern'
		case 'dependentRequired':
			return `${fault.dependent} beside ${fault.key}`
	}
}

/** One word alone; two as `a or b`; three or more as `a, b, or c`. */
function joinedOf(params: { words: readonly string[] }): string {
	const { words } = params
	if (words.length <= 2) return words.join(' or ')
	return `${words.slice(0, -1).join(', ')}, or ${String(words.at(-1))}`
}

function valueTextOf(value: unknown): string {
	return typeof value === 'string' ? value : JSON.stringify(value)
}
