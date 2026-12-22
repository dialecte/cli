/**
 * The validator over the cli's schema subset: each keyword's fault as a structured value and as a checker line
 * (T-1), the fault order and nested paths (T-2), and the schema faults (T-3).
 */
import { faultLinesOf, schemaFaultsOf, schemaShapeFaultsOf } from './schema-faults.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema, JsonSchemas, SchemaValueFault } from './json-schema.types.ts'

const LABEL = 'case.schema.json'

/** The schemas of a case: the schema under test under its label, plus the siblings it may `$ref`. */
function schemasOf(params: { schema: JsonSchema; siblings?: JsonSchemas }): JsonSchemas {
	return { ...params.siblings, [LABEL]: params.schema }
}

const SIBLING: JsonSchema = {
	type: 'object',
	$defs: {
		lot: {
			type: 'object',
			required: ['id'],
			properties: { id: { type: 'string' }, run: { $ref: '#/$defs/run' } },
		},
		run: { type: 'object', required: ['runner'] },
	},
}

type ValueRow = {
	value: unknown
	schema: JsonSchema
	siblings?: JsonSchemas
	faults: readonly SchemaValueFault[]
	lines: readonly string[]
}

/** The faults with their lines, so one run of the validator is asserted both ways. */
function withLines(faults: SchemaValueFault[]): { faults: SchemaValueFault[]; lines: string[] } {
	return { faults, lines: faultLinesOf({ faults }) }
}

const KEYWORD_CASES: Record<string, ValueRow> = {
	'every keyword of the subset, a valid value -> no fault': {
		value: {
			name: 'ab',
			code: 'a1',
			kind: 'x',
			fixed: 1,
			count: 3,
			whole: 2,
			flag: true,
			nothing: null,
			list: [1, 2],
			map: { a: 1 },
			pair: { a: 1, b: 2 },
			ref: 1,
			other: {},
			either: 'x',
			both: { x: 1 },
			any: 'whatever',
			multi: 3,
		},
		schema: {
			$schema: 'https://json-schema.org/draft/2020-12/schema',
			$id: LABEL,
			$comment: 'c',
			title: 't',
			description: 'd',
			type: 'object',
			required: ['name'],
			minProperties: 2,
			additionalProperties: false,
			properties: {
				name: { type: 'string', minLength: 2 },
				code: { type: 'string', pattern: '^[a-z][0-9]$' },
				kind: { enum: ['x', 'y'] },
				fixed: { const: 1 },
				count: { type: 'number', minimum: 3 },
				whole: { type: 'integer' },
				flag: { type: 'boolean' },
				nothing: { type: 'null' },
				list: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number' } },
				map: { type: 'object', additionalProperties: { type: 'number' } },
				pair: { type: 'object', dependentRequired: { a: ['b'] } },
				ref: { $ref: '#/$defs/n' },
				other: { $ref: 'sibling.schema.json' },
				either: { oneOf: [{ type: 'string' }, { type: 'number' }] },
				both: { allOf: [{ type: 'object' }, { required: ['x'] }] },
				any: {},
				multi: { type: ['string', 'number', 'null'] },
			},
			$defs: { n: { type: 'number' } },
		},
		siblings: { 'sibling.schema.json': SIBLING },
		faults: [],
		lines: [],
	},
	'const: another value -> const fault': {
		value: { kind: 'b' },
		schema: { type: 'object', properties: { kind: { const: 'a' } } },
		faults: [{ kind: 'const', path: ['kind'], value: 'a' }],
		lines: ['$.kind: not the const'],
	},
	'const: an equal object -> no fault': {
		value: { kind: { a: [1] } },
		schema: { type: 'object', properties: { kind: { const: { a: [1] } } } },
		faults: [],
		lines: [],
	},
	'const: an equal object with its keys in another order -> no fault': {
		value: { a: 1, b: 2 },
		schema: { const: { b: 2, a: 1 } },
		faults: [],
		lines: [],
	},
	'enum: a value outside -> enum fault': {
		value: 'c',
		schema: { enum: ['a', 'b'] },
		faults: [{ kind: 'enum', path: [], values: ['a', 'b'] }],
		lines: ['$: not in enum'],
	},
	'enum: a value inside -> no fault': {
		value: 'b',
		schema: { enum: ['a', 'b'] },
		faults: [],
		lines: [],
	},
	'enum: a list value equal to a member by deep equality -> no fault': {
		value: [1],
		schema: { enum: [[1], { a: 1 }] },
		faults: [],
		lines: [],
	},
	'type array: a member -> no fault': {
		value: 'x',
		schema: { type: ['string', 'null'] },
		faults: [],
		lines: [],
	},
	'type array: the other member -> no fault': {
		value: null,
		schema: { type: ['string', 'null'] },
		faults: [],
		lines: [],
	},
	'type array: a non-member -> one type fault naming both': {
		value: 3,
		schema: { type: ['string', 'null'] },
		faults: [{ kind: 'type', path: [], expected: ['string', 'null'] }],
		lines: ['$: not a string or null'],
	},
	'type array of three names: a non-member -> names in schema order': {
		value: true,
		schema: { type: ['string', 'number', 'null'] },
		faults: [{ kind: 'type', path: [], expected: ['string', 'number', 'null'] }],
		lines: ['$: not a string or number or null'],
	},
	'type array starting with a vowel word: a non-member -> the article of the first name': {
		value: 'x',
		schema: { type: ['object', 'null'] },
		faults: [{ kind: 'type', path: [], expected: ['object', 'null'] }],
		lines: ['$: not an object or null'],
	},
	'type: one name -> its name in the line': {
		value: 'x',
		schema: { type: 'number' },
		faults: [{ kind: 'type', path: [], expected: ['number'] }],
		lines: ['$: not a number'],
	},
	'integer: 1.5 -> type fault, no minimum fault': {
		value: 1.5,
		schema: { type: 'integer', minimum: 5 },
		faults: [{ kind: 'type', path: [], expected: ['integer'] }],
		lines: ['$: not an integer'],
	},
	'integer: a whole number -> no fault': {
		value: 2,
		schema: { type: 'integer' },
		faults: [],
		lines: [],
	},
	'object: null -> type fault, no required fault': {
		value: null,
		schema: { type: 'object', required: ['a'] },
		faults: [{ kind: 'type', path: [], expected: ['object'] }],
		lines: ['$: not an object'],
	},
	'object: a list -> type fault, no required fault': {
		value: [],
		schema: { type: 'object', required: ['a'] },
		faults: [{ kind: 'type', path: [], expected: ['object'] }],
		lines: ['$: not an object'],
	},
	'object: a string with an allOf part -> only the type fault': {
		value: 'x',
		schema: { type: 'object', allOf: [{ required: ['a'] }] },
		faults: [{ kind: 'type', path: [], expected: ['object'] }],
		lines: ['$: not an object'],
	},
	'array: an object -> type fault, no minItems fault': {
		value: {},
		schema: { type: 'array', minItems: 1 },
		faults: [{ kind: 'type', path: [], expected: ['array'] }],
		lines: ['$: not an array'],
	},
	'minItems: fewer items -> below minItems': {
		value: [1],
		schema: { type: 'array', minItems: 2 },
		faults: [{ kind: 'value', path: [], constraint: 'minItems', limit: 2 }],
		lines: ['$: below minItems 2'],
	},
	'minItems: fewer items and a bad item -> the count first, then the item': {
		value: [1],
		schema: { type: 'array', minItems: 3, items: { type: 'string' } },
		faults: [
			{ kind: 'value', path: [], constraint: 'minItems', limit: 3 },
			{ kind: 'type', path: [0], expected: ['string'] },
		],
		lines: ['$: below minItems 3', '$[0]: not a string'],
	},
	'maxItems: more items -> above maxItems': {
		value: [1, 2, 3],
		schema: { type: 'array', maxItems: 2 },
		faults: [{ kind: 'value', path: [], constraint: 'maxItems', limit: 2 }],
		lines: ['$: above maxItems 2'],
	},
	'maxItems: exactly the maximum -> no fault': {
		value: [1, 2],
		schema: { type: 'array', maxItems: 2 },
		faults: [],
		lines: [],
	},
	'minimum: below -> below minimum': {
		value: 2,
		schema: { type: 'number', minimum: 3 },
		faults: [{ kind: 'value', path: [], constraint: 'minimum', limit: 3 }],
		lines: ['$: below minimum'],
	},
	'minLength: a shorter string -> shorter than minLength': {
		value: 'a',
		schema: { type: 'string', minLength: 2 },
		faults: [{ kind: 'value', path: [], constraint: 'minLength', limit: 2 }],
		lines: ['$: shorter than minLength 2'],
	},
	'pattern: a string not matching -> does not match pattern': {
		value: 'b',
		schema: { type: 'string', pattern: '^a+$' },
		faults: [{ kind: 'value', path: [], constraint: 'pattern' }],
		lines: ['$: does not match pattern'],
	},
	'pattern: a string matching anywhere -> no fault (unanchored)': {
		value: 'xay',
		schema: { type: 'string', pattern: 'a' },
		faults: [],
		lines: [],
	},
	'minProperties: fewer keys -> below minProperties': {
		value: { a: 1 },
		schema: { type: 'object', minProperties: 2 },
		faults: [{ kind: 'value', path: [], constraint: 'minProperties', limit: 2 }],
		lines: ['$: below minProperties 2'],
	},
	'dependentRequired: the key present, the dependent missing -> one fault': {
		value: { a: 1 },
		schema: { type: 'object', dependentRequired: { a: ['b'] } },
		faults: [
			{ kind: 'value', path: [], constraint: 'dependentRequired', key: 'a', dependent: 'b' },
		],
		lines: ['$: missing b, required by a'],
	},
	'dependentRequired: the key absent -> no fault': {
		value: { c: 1 },
		schema: { type: 'object', dependentRequired: { a: ['b'] } },
		faults: [],
		lines: [],
	},
	'oneOf: no branch holds -> one one-of fault': {
		value: true,
		schema: { oneOf: [{ type: 'string' }, { type: 'number' }] },
		faults: [{ kind: 'one-of', path: [], matched: 0 }],
		lines: ['$: matches none of oneOf'],
	},
	'oneOf: two branches hold -> one one-of fault, several': {
		value: 'x',
		schema: { oneOf: [{ type: 'string' }, { type: 'string', minLength: 1 }] },
		faults: [{ kind: 'one-of', path: [], matched: 2 }],
		lines: ['$: matches several of oneOf'],
	},
	'oneOf: three branches hold -> the count is three': {
		value: 'x',
		schema: { oneOf: [{}, { type: 'string' }, { minLength: 1 }] },
		faults: [{ kind: 'one-of', path: [], matched: 3 }],
		lines: ['$: matches several of oneOf'],
	},
	'oneOf: exactly one branch holds -> no fault': {
		value: 'x',
		schema: { oneOf: [{ type: 'string' }, { type: 'number' }] },
		faults: [],
		lines: [],
	},
	'oneOf: a branch that fails only by a nested fault -> not holding': {
		value: { a: 1 },
		schema: {
			oneOf: [
				{ type: 'object', required: ['b'] },
				{ type: 'object', required: ['a'] },
			],
		},
		faults: [],
		lines: [],
	},
	'additionalProperties absent: an extra key -> open, no fault': {
		value: { a: 1, extra: 2 },
		schema: { type: 'object', properties: { a: { type: 'number' } } },
		faults: [],
		lines: [],
	},
	'additionalProperties true: an extra key -> open, no fault': {
		value: { a: 1, extra: 2 },
		schema: { type: 'object', properties: { a: { type: 'number' } }, additionalProperties: true },
		faults: [],
		lines: [],
	},
	'additionalProperties false: an extra key -> unknown key': {
		value: { a: 1, extra: 2 },
		schema: { type: 'object', properties: { a: { type: 'number' } }, additionalProperties: false },
		faults: [{ kind: 'unknown-key', path: ['extra'] }],
		lines: ['$.extra: unknown key'],
	},
	'additionalProperties a schema: each extra value is checked -> a fault for the bad one': {
		value: { a: 1, b: 'x', c: 2 },
		schema: { type: 'object', additionalProperties: { type: 'number' } },
		faults: [{ kind: 'type', path: ['b'], expected: ['number'] }],
		lines: ['$.b: not a number'],
	},
	'additionalProperties a schema: several bad extras -> in code-unit order': {
		value: { c: 'x', b: 'y' },
		schema: { type: 'object', additionalProperties: { type: 'number' } },
		faults: [
			{ kind: 'type', path: ['b'], expected: ['number'] },
			{ kind: 'type', path: ['c'], expected: ['number'] },
		],
		lines: ['$.b: not a number', '$.c: not a number'],
	},
	'allOf: a closed part given a key only a sibling part defines -> unknown key': {
		value: { a: 'x', b: 'y' },
		schema: {
			allOf: [
				{ type: 'object', properties: { a: { type: 'string' } }, additionalProperties: false },
				{ type: 'object', properties: { b: { type: 'string' } } },
			],
		},
		faults: [{ kind: 'unknown-key', path: ['b'] }],
		lines: ['$.b: unknown key'],
	},
	'allOf: every part holds -> no fault': {
		value: { a: 'x' },
		schema: { allOf: [{ type: 'object' }, { required: ['a'] }] },
		faults: [],
		lines: [],
	},
	'allOf: two failing parts -> both faults, in part order': {
		value: 1,
		schema: { allOf: [{ type: 'string' }, { type: 'boolean' }] },
		faults: [
			{ kind: 'type', path: [], expected: ['string'] },
			{ kind: 'type', path: [], expected: ['boolean'] },
		],
		lines: ['$: not a string', '$: not a boolean'],
	},
}

describe('schemaFaultsOf: each keyword (T-1)', () => {
	it.each(Object.entries(KEYWORD_CASES))('%s', (_name, row) => {
		expect(
			withLines(
				schemaFaultsOf({
					value: row.value,
					schema: row.schema,
					schemas: schemasOf({ schema: row.schema, siblings: row.siblings }),
				}),
			),
		).toEqual({ faults: row.faults, lines: row.lines })
	})
})

const ORDER_CASES: Record<string, ValueRow> = {
	'a required property missing, before and after present ones -> missing at its place': {
		value: { b: 1 },
		schema: {
			type: 'object',
			required: ['a', 'c'],
			properties: { a: { type: 'string' }, b: { type: 'string' }, c: { type: 'string' } },
		},
		faults: [
			{ kind: 'missing', path: ['a'], schema: { type: 'string' } },
			{ kind: 'type', path: ['b'], expected: ['string'] },
			{ kind: 'missing', path: ['c'], schema: { type: 'string' } },
		],
		lines: ['$.a: missing', '$.b: not a string', '$.c: missing'],
	},
	'a missing property with a $ref schema -> the node as written, unresolved': {
		value: {},
		schema: {
			type: 'object',
			required: ['a'],
			properties: { a: { $ref: '#/$defs/a' } },
			$defs: { a: { type: 'string' } },
		},
		faults: [{ kind: 'missing', path: ['a'], schema: { $ref: '#/$defs/a' } }],
		lines: ['$.a: missing'],
	},
	'one unknown key beside a known fault -> after the known ones': {
		value: { z: 1, k: 5 },
		schema: {
			type: 'object',
			properties: { k: { type: 'string' } },
			additionalProperties: false,
		},
		faults: [
			{ kind: 'type', path: ['k'], expected: ['string'] },
			{ kind: 'unknown-key', path: ['z'] },
		],
		lines: ['$.k: not a string', '$.z: unknown key'],
	},
	'several unknown keys -> in code-unit order, not insertion order': {
		value: { z: 1, a: 1, B: 1, _: 1 },
		schema: { type: 'object', additionalProperties: false },
		faults: [
			{ kind: 'unknown-key', path: ['B'] },
			{ kind: 'unknown-key', path: ['_'] },
			{ kind: 'unknown-key', path: ['a'] },
			{ kind: 'unknown-key', path: ['z'] },
		],
		lines: ['$.B: unknown key', '$._: unknown key', '$.a: unknown key', '$.z: unknown key'],
	},
	'missing and unknown together -> the missing key at its place, unknown keys last': {
		value: { z: 1, b: 'x' },
		schema: {
			type: 'object',
			required: ['a'],
			properties: { a: { type: 'string' }, b: { type: 'string' } },
			additionalProperties: false,
		},
		faults: [
			{ kind: 'missing', path: ['a'], schema: { type: 'string' } },
			{ kind: 'unknown-key', path: ['z'] },
		],
		lines: ['$.a: missing', '$.z: unknown key'],
	},
	'depth first: a fault inside the first property -> before the second property': {
		value: { a: { inner: 1 }, b: 2 },
		schema: {
			type: 'object',
			properties: {
				a: { type: 'object', properties: { inner: { type: 'string' } } },
				b: { type: 'string' },
			},
		},
		faults: [
			{ kind: 'type', path: ['a', 'inner'], expected: ['string'] },
			{ kind: 'type', path: ['b'], expected: ['string'] },
		],
		lines: ['$.a.inner: not a string', '$.b: not a string'],
	},
	'items: faults in several items -> in index order': {
		value: ['a', 1, 'b', 2],
		schema: { type: 'array', items: { type: 'string' } },
		faults: [
			{ kind: 'type', path: [1], expected: ['string'] },
			{ kind: 'type', path: [3], expected: ['string'] },
		],
		lines: ['$[1]: not a string', '$[3]: not a string'],
	},
	'a type fault -> stops the other checks of that value': {
		value: 'x',
		schema: { type: 'number', const: 1, enum: [1], minimum: 5 },
		faults: [{ kind: 'type', path: [], expected: ['number'] }],
		lines: ['$: not a number'],
	},
	'const, enum and constraints of one value -> in that order': {
		value: 'a',
		schema: { type: 'string', const: 'b', enum: ['c'], minLength: 3, pattern: '^z' },
		faults: [
			{ kind: 'const', path: [], value: 'b' },
			{ kind: 'enum', path: [], values: ['c'] },
			{ kind: 'value', path: [], constraint: 'minLength', limit: 3 },
			{ kind: 'value', path: [], constraint: 'pattern' },
		],
		lines: [
			'$: not the const',
			'$: not in enum',
			'$: shorter than minLength 3',
			'$: does not match pattern',
		],
	},
	'a value constraint of an object -> before its properties': {
		value: { a: 1 },
		schema: {
			type: 'object',
			minProperties: 3,
			properties: { a: { type: 'string' } },
		},
		faults: [
			{ kind: 'value', path: [], constraint: 'minProperties', limit: 3 },
			{ kind: 'type', path: ['a'], expected: ['string'] },
		],
		lines: ['$: below minProperties 3', '$.a: not a string'],
	},
	'properties, a required name with no entry, then each allOf part -> in that order': {
		value: { a: 1 },
		schema: {
			type: 'object',
			required: ['r'],
			properties: { a: { type: 'string' } },
			allOf: [{ required: ['p'] }, { required: ['q'] }],
		},
		faults: [
			{ kind: 'type', path: ['a'], expected: ['string'] },
			{ kind: 'missing', path: ['r'] },
			{ kind: 'missing', path: ['p'] },
			{ kind: 'missing', path: ['q'] },
		],
		lines: ['$.a: not a string', '$.r: missing', '$.p: missing', '$.q: missing'],
	},
	'a required name with no properties entry, present -> no fault': {
		value: { a: 'x', kind: 1 },
		schema: { type: 'object', required: ['a', 'kind'], properties: { a: { type: 'string' } } },
		faults: [],
		lines: [],
	},
	'a required name with no properties entry, missing -> after the listed properties': {
		value: {},
		schema: {
			type: 'object',
			required: ['kind', 'b'],
			properties: { a: { type: 'string' }, b: { type: 'string' } },
		},
		faults: [
			{ kind: 'missing', path: ['b'], schema: { type: 'string' } },
			{ kind: 'missing', path: ['kind'] },
		],
		lines: ['$.b: missing', '$.kind: missing'],
	},
	'required names with no properties entry, missing -> in required order': {
		value: {},
		schema: {
			type: 'object',
			required: ['z', 'k'],
			properties: { a: { type: 'string' } },
		},
		faults: [
			{ kind: 'missing', path: ['z'] },
			{ kind: 'missing', path: ['k'] },
		],
		lines: ['$.z: missing', '$.k: missing'],
	},
	'a $ref to $defs, an array of $ref items, a sibling $ref, a oneOf in an item -> nested paths': {
		value: {
			lanes: [{ mode: 'running' }, { mode: 5, run: {}, target: true }],
			owner: { run: {} },
		},
		schema: {
			type: 'object',
			properties: {
				lanes: { type: 'array', items: { $ref: '#/$defs/lane' } },
				owner: { $ref: 'sibling.schema.json#/$defs/lot' },
			},
			$defs: {
				lane: {
					type: 'object',
					required: ['mode'],
					properties: {
						mode: { enum: ['running', 'hold', 'paused'] },
						run: { $ref: 'sibling.schema.json#/$defs/run' },
						target: { oneOf: [{ type: 'string' }, { type: 'number' }] },
					},
				},
			},
		},
		siblings: { 'sibling.schema.json': SIBLING },
		faults: [
			{ kind: 'enum', path: ['lanes', 1, 'mode'], values: ['running', 'hold', 'paused'] },
			{ kind: 'missing', path: ['lanes', 1, 'run', 'runner'] },
			{ kind: 'one-of', path: ['lanes', 1, 'target'], matched: 0 },
			{ kind: 'missing', path: ['owner', 'id'], schema: { type: 'string' } },
			{ kind: 'missing', path: ['owner', 'run', 'runner'] },
		],
		lines: [
			'$.lanes[1].mode: not in enum',
			'$.lanes[1].run.runner: missing',
			'$.lanes[1].target: matches none of oneOf',
			'$.owner.id: missing',
			'$.owner.run.runner: missing',
		],
	},
	'a fault at the leaf of nested objects and lists -> one fault with the full path': {
		value: { a: { b: [{ c: [{ d: 'x' }] }] } },
		schema: {
			type: 'object',
			properties: {
				a: {
					type: 'object',
					properties: {
						b: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									c: {
										type: 'array',
										items: { type: 'object', properties: { d: { type: 'number' } } },
									},
								},
							},
						},
					},
				},
			},
		},
		faults: [{ kind: 'type', path: ['a', 'b', 0, 'c', 0, 'd'], expected: ['number'] }],
		lines: ['$.a.b[0].c[0].d: not a number'],
	},
}

describe('schemaFaultsOf: order and paths (T-2)', () => {
	it.each(Object.entries(ORDER_CASES))('%s', (_name, row) => {
		expect(
			withLines(
				schemaFaultsOf({
					value: row.value,
					schema: row.schema,
					schemas: schemasOf({ schema: row.schema, siblings: row.siblings }),
				}),
			),
		).toEqual({ faults: row.faults, lines: row.lines })
	})
})

type ShapeRow = {
	schema: JsonSchema
	siblings?: JsonSchemas
	/** The one expected fault; none when the schema is accepted. */
	fault?: { schema?: string; pointer?: string; cause: RegExp }
}

const SHAPE_CASES: Record<string, ShapeRow> = {
	'a schema using every keyword of the subset -> no fault': {
		schema: {
			$schema: 'https://json-schema.org/draft/2020-12/schema',
			$id: LABEL,
			$comment: 'c',
			title: 't',
			description: 'd',
			type: 'object',
			required: ['a'],
			minProperties: 1,
			dependentRequired: { a: ['b'] },
			properties: {
				a: { type: ['string', 'null'], minLength: 1, pattern: '^a', enum: ['a', null], const: 'a' },
				b: { type: 'array', items: { $ref: '#/$defs/n' }, minItems: 0, maxItems: 3 },
				c: { type: 'integer', minimum: 0 },
				d: { type: 'boolean' },
				e: {},
				f: { allOf: [{ type: 'object' }, { required: ['x'] }] },
			},
			additionalProperties: false,
			$defs: { n: { type: 'number' } },
		},
	},
	'unsupported if at the root -> fault naming the keyword': {
		schema: { type: 'object', if: { required: ['a'] } },
		fault: { pointer: '/if', cause: /if/ },
	},
	'unsupported format, nested in properties -> fault with the pointer': {
		schema: { type: 'object', properties: { a: { type: 'string', format: 'date' } } },
		fault: { pointer: '/properties/a/format', cause: /format/ },
	},
	'unsupported x-source, nested in items -> fault with the pointer': {
		schema: { type: 'array', items: { type: 'string', 'x-source': 'page' } },
		fault: { pointer: '/items/x-source', cause: /x-source/ },
	},
	'unsupported anyOf -> fault': {
		schema: { anyOf: [{ type: 'string' }] },
		fault: { pointer: '/anyOf', cause: /anyOf/ },
	},
	'unsupported patternProperties -> fault': {
		schema: { type: 'object', patternProperties: { '^a': { type: 'string' } } },
		fault: { pointer: '/patternProperties', cause: /patternProperties/ },
	},
	'$ref to a properties pointer -> fault': {
		schema: {
			type: 'object',
			properties: { a: { type: 'string' }, b: { $ref: '#/properties/a' } },
		},
		fault: { pointer: '/properties/b/$ref', cause: /\$ref/ },
	},
	'$ref to an anchor -> fault': {
		schema: { type: 'object', properties: { b: { $ref: '#lane' } } },
		fault: { pointer: '/properties/b/$ref', cause: /\$ref/ },
	},
	'$ref to a missing def -> fault': {
		schema: { type: 'object', properties: { b: { $ref: '#/$defs/nope' } } },
		fault: { pointer: '/properties/b/$ref', cause: /\$ref/ },
	},
	'$ref to a sibling not given -> fault': {
		schema: { type: 'object', properties: { b: { $ref: 'other.schema.json' } } },
		fault: { pointer: '/properties/b/$ref', cause: /\$ref/ },
	},
	'$ref to a def missing in a given sibling -> fault': {
		schema: { type: 'object', properties: { b: { $ref: 'sibling.schema.json#/$defs/nope' } } },
		siblings: { 'sibling.schema.json': SIBLING },
		fault: { pointer: '/properties/b/$ref', cause: /\$ref/ },
	},
	'$ref to a given sibling and to one of its defs -> no fault': {
		schema: {
			type: 'object',
			properties: {
				a: { $ref: 'sibling.schema.json' },
				b: { $ref: 'sibling.schema.json#/$defs/lot' },
			},
		},
		siblings: { 'sibling.schema.json': SIBLING },
	},
	'a $ref cycle with no object between -> fault naming the cycle': {
		schema: {
			type: 'object',
			properties: { a: { $ref: '#/$defs/a' } },
			$defs: { a: { $ref: '#/$defs/a' } },
		},
		fault: { pointer: '/$defs/a/$ref', cause: /cycle/i },
	},
	'a $ref cycle through an object -> no fault': {
		schema: {
			type: 'object',
			properties: { a: { $ref: '#/$defs/node' } },
			$defs: { node: { type: 'object', properties: { next: { $ref: '#/$defs/node' } } } },
		},
	},
	'an unknown type name -> fault': {
		schema: { type: 'str' },
		fault: { pointer: '/type', cause: /type/ },
	},
	'an unknown name in a type array -> fault': {
		schema: { type: ['string', 'nope'] },
		fault: { pointer: '/type', cause: /type/ },
	},
	'type not a string or an array -> fault': {
		schema: { type: 3 },
		fault: { pointer: '/type', cause: /type/ },
	},
	'required a string -> fault naming the pointer': {
		schema: { type: 'object', required: 'a' },
		fault: { pointer: '/required', cause: /required/ },
	},
	'enum a number -> fault': {
		schema: { enum: 5 },
		fault: { pointer: '/enum', cause: /enum/ },
	},
	'maxItems a string -> fault': {
		schema: { type: 'array', maxItems: '2' },
		fault: { pointer: '/maxItems', cause: /maxItems/ },
	},
	'minimum a string -> fault': {
		schema: { type: 'number', minimum: '2' },
		fault: { pointer: '/minimum', cause: /minimum/ },
	},
	'minProperties a string -> fault': {
		schema: { type: 'object', minProperties: '2' },
		fault: { pointer: '/minProperties', cause: /minProperties/ },
	},
	'a nested $ref beside $defs -> fault': {
		schema: {
			type: 'object',
			properties: { a: { $ref: '#/$defs/a', $defs: {} } },
			$defs: { a: { type: 'string' } },
		},
		fault: { pointer: '/properties/a/$defs', cause: /\$defs/ },
	},
	'a nested $ref beside $id -> fault': {
		schema: {
			type: 'object',
			properties: { a: { $ref: '#/$defs/a', $id: 'x' } },
			$defs: { a: { type: 'string' } },
		},
		fault: { pointer: '/properties/a/$id', cause: /\$id/ },
	},
	'minItems a string -> fault': {
		schema: { type: 'array', minItems: '2' },
		fault: { pointer: '/minItems', cause: /minItems/ },
	},
	'minLength negative -> fault': {
		schema: { type: 'string', minLength: -1 },
		fault: { pointer: '/minLength', cause: /minLength/ },
	},
	'pattern a number -> fault': {
		schema: { type: 'string', pattern: 5 },
		fault: { pointer: '/pattern', cause: /pattern/ },
	},
	'additionalProperties a string -> fault': {
		schema: { type: 'object', additionalProperties: 'x' },
		fault: { pointer: '/additionalProperties', cause: /additionalProperties/ },
	},
	'a properties entry not an object -> fault naming the entry': {
		schema: { type: 'object', properties: { a: 'x' } },
		fault: { pointer: '/properties/a', cause: /properties/ },
	},
	'a $defs entry not an object -> fault naming the entry': {
		schema: { type: 'object', $defs: { a: 'x' } },
		fault: { pointer: '/$defs/a', cause: /\$defs/ },
	},
	'$ref beside a type -> fault': {
		schema: {
			type: 'object',
			properties: { a: { $ref: '#/$defs/a', type: 'string' } },
			$defs: { a: { type: 'string' } },
		},
		fault: { pointer: '/properties/a/type', cause: /type/ },
	},
	'$ref beside the annotations -> no fault': {
		schema: {
			type: 'object',
			properties: { a: { $ref: '#/$defs/a', description: 'd', $comment: 'c', title: 't' } },
			$defs: { a: { type: 'string' } },
		},
	},
	'a root $ref beside $id, $schema and $defs -> no fault': {
		schema: {
			$schema: 'https://json-schema.org/draft/2020-12/schema',
			$id: LABEL,
			$ref: '#/$defs/a',
			$defs: { a: { type: 'string' } },
		},
	},
	'oneOf beside a type -> fault': {
		schema: { type: 'object', properties: { a: { type: 'string', oneOf: [{ type: 'string' }] } } },
		fault: { pointer: '/properties/a/type', cause: /type/ },
	},
	'oneOf beside the annotations -> no fault': {
		schema: { oneOf: [{ type: 'string' }], description: 'd', $comment: 'c', title: 't' },
	},
	'a root oneOf beside $id, $schema and $defs -> no fault': {
		schema: {
			$schema: 'https://json-schema.org/draft/2020-12/schema',
			$id: LABEL,
			oneOf: [{ $ref: '#/$defs/a' }, { type: 'number' }],
			$defs: { a: { type: 'string' } },
		},
	},
	'a nested oneOf beside $defs -> fault': {
		schema: { type: 'object', properties: { a: { oneOf: [{ type: 'string' }], $defs: {} } } },
		fault: { pointer: '/properties/a/$defs', cause: /\$defs/ },
	},
	'additionalProperties a schema beside non-empty properties -> fault': {
		schema: {
			type: 'object',
			properties: { a: { type: 'string' } },
			additionalProperties: { type: 'string' },
		},
		fault: { pointer: '/additionalProperties', cause: /additionalProperties/ },
	},
	'additionalProperties a schema beside empty properties -> no fault': {
		schema: { type: 'object', properties: {}, additionalProperties: { type: 'string' } },
	},
	'additionalProperties a schema, no properties -> no fault': {
		schema: { type: 'object', additionalProperties: { type: 'string' } },
	},
	'an unsupported keyword in a oneOf branch no value takes -> fault (eager walk)': {
		schema: { oneOf: [{ type: 'string' }, { format: 'x' }] },
		fault: { pointer: '/oneOf/1/format', cause: /format/ },
	},
	'an unsupported keyword in an unreferenced $defs entry -> fault (eager walk)': {
		schema: { type: 'object', $defs: { unused: { type: 'string', format: 'x' } } },
		fault: { pointer: '/$defs/unused/format', cause: /format/ },
	},
	'an unsupported keyword in an allOf part -> fault': {
		schema: { allOf: [{ type: 'object' }, { type: 'object', else: {} }] },
		fault: { pointer: '/allOf/1/else', cause: /else/ },
	},
}

describe('schemaShapeFaultsOf (T-3)', () => {
	it.each(Object.entries(SHAPE_CASES))('%s', (_name, row) => {
		expect(
			schemaShapeFaultsOf({ schemas: schemasOf({ schema: row.schema, siblings: row.siblings }) }),
		).toEqual(
			row.fault === undefined
				? []
				: [
						expect.objectContaining({
							schema: row.fault.schema ?? LABEL,
							...(row.fault.pointer === undefined ? {} : { pointer: row.fault.pointer }),
							cause: expect.stringMatching(row.fault.cause),
						}),
					],
		)
	})

	it('a fault in a sibling schema -> names the sibling label', () => {
		expect(
			schemaShapeFaultsOf({
				schemas: schemasOf({
					schema: { type: 'string' },
					siblings: { 'sibling.schema.json': { type: 'object', format: 'x' } },
				}),
			}),
		).toEqual([
			expect.objectContaining({
				schema: 'sibling.schema.json',
				pointer: '/format',
				cause: expect.stringMatching(/format/),
			}),
		])
	})

	it('two faults in one schema -> both, none dropped', () => {
		expect(
			schemaShapeFaultsOf({
				schemas: schemasOf({ schema: { type: 'object', format: 'x', if: {} } }),
			}),
		).toEqual([
			expect.objectContaining({ pointer: '/format' }),
			expect.objectContaining({ pointer: '/if' }),
		])
	})
})

describe('schemaFaultsOf: a schema fault (T-3)', () => {
	it('an unsupported keyword -> throws naming the schema, the pointer and the keyword', () => {
		const schema: JsonSchema = { type: 'object', properties: { a: { format: 'date' } } }
		expect(() => schemaFaultsOf({ value: {}, schema, schemas: schemasOf({ schema }) })).toThrow(
			/^(?=.*case\.schema\.json)(?=.*\/properties\/a\/format)(?=.*format)/s,
		)
	})

	it('a keyword in a branch the value does not take -> still throws (eager walk)', () => {
		const schema: JsonSchema = { oneOf: [{ type: 'string' }, { format: 'x' }] }
		expect(() => schemaFaultsOf({ value: 'x', schema, schemas: schemasOf({ schema }) })).toThrow(
			/\/oneOf\/1\/format/,
		)
	})

	it('an unresolved $ref -> throws before judging the value', () => {
		const schema: JsonSchema = { $ref: '#/$defs/nope' }
		expect(() => schemaFaultsOf({ value: 1, schema, schemas: schemasOf({ schema }) })).toThrow(
			/^(?=.*case\.schema\.json)(?=.*\/\$ref)/s,
		)
	})

	it('a fault in a sibling schema the value never reaches -> still throws, naming the sibling', () => {
		const schema: JsonSchema = { type: 'string' }
		const siblings: JsonSchemas = { 'sibling.schema.json': { type: 'object', format: 'x' } }
		expect(() =>
			schemaFaultsOf({ value: 'x', schema, schemas: schemasOf({ schema, siblings }) }),
		).toThrow(/^(?=.*sibling\.schema\.json)(?=.*\/format)/s)
	})
})
