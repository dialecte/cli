/**
 * The validator over the cli's schema subset: the faults of the schemas themselves, the faults of a value against
 * one of them, and the checker lines of value faults.
 */
import { VOWEL_INITIAL } from './json-schema.constants.ts'
import { nodeShapeFaultsOf } from './schema-shape.ts'
import { valueFaultsOf } from './schema-value.ts'

import type {
	FaultLinesParams,
	SchemaFault,
	SchemaFaultsParams,
	SchemaShapeFaultsParams,
	SchemaValueFault,
} from './json-schema.types.ts'

/** The value faults of `value` against `schema`; throws the first schema fault when the schemas break the subset. */
export function schemaFaultsOf(params: SchemaFaultsParams): SchemaValueFault[] {
	const { value, schema, schemas } = params
	const [first] = schemaShapeFaultsOf({ schemas })
	if (first !== undefined) throw new Error(`${first.schema}#${first.pointer}: ${first.cause}`)
	const label = Object.keys(schemas).find(function isSchema(key) {
		return schemas[key] === schema
	})
	if (label === undefined) throw new Error('the schema to check is not one of the given schemas')
	return valueFaultsOf({ value, at: { label, pointer: '', node: schema }, schemas, path: [] })
}

/** The faults of the schemas themselves: the subset, keyword forms, `$ref` forms and targets, cycles, siblings. */
export function schemaShapeFaultsOf(params: SchemaShapeFaultsParams): SchemaFault[] {
	const { schemas } = params
	return Object.entries(schemas).flatMap(function fileFaults([label, schema]) {
		return nodeShapeFaultsOf({ at: { label, pointer: '', node: schema }, isRoot: true, schemas })
	})
}

/** The checker lines of value faults, one per fault. */
export function faultLinesOf(params: FaultLinesParams): string[] {
	const { faults } = params
	return faults.map(function lineOf(fault) {
		return `${pathTextOf({ path: fault.path })}: ${faultTextOf({ fault })}`
	})
}

/** `$`, then `.key` for a key and `[index]` for an item. */
function pathTextOf(params: { path: SchemaValueFault['path'] }): string {
	return params.path
		.map(function segmentText(segment) {
			return typeof segment === 'number' ? `[${segment}]` : `.${segment}`
		})
		.reduce(function joined(text, segment) {
			return `${text}${segment}`
		}, '$')
}

function faultTextOf(params: { fault: SchemaValueFault }): string {
	const { fault } = params
	switch (fault.kind) {
		case 'missing':
			return 'missing'
		case 'unknown-key':
			return 'unknown key'
		case 'type':
			return `not ${articleOf({ word: fault.expected[0] ?? '' })} ${fault.expected.join(' or ')}`
		case 'enum':
			return 'not in enum'
		case 'const':
			return 'not the const'
		case 'one-of':
			return fault.matched === 0 ? 'matches none of oneOf' : 'matches several of oneOf'
		case 'value':
			return constraintTextOf({ fault })
	}
}

/** `an` before a vowel-initial word, else `a`. */
function articleOf(params: { word: string }): string {
	return VOWEL_INITIAL.test(params.word) ? 'an' : 'a'
}

function constraintTextOf(params: { fault: Extract<SchemaValueFault, { kind: 'value' }> }): string {
	const { fault } = params
	switch (fault.constraint) {
		case 'minItems':
			return `below minItems ${fault.limit}`
		case 'maxItems':
			return `above maxItems ${fault.limit}`
		case 'minimum':
			return 'below minimum'
		case 'minLength':
			return `shorter than minLength ${fault.limit}`
		case 'minProperties':
			return `below minProperties ${fault.limit}`
		case 'pattern':
			return 'does not match pattern'
		case 'dependentRequired':
			return `missing ${fault.dependent}, required by ${fault.key}`
	}
}
