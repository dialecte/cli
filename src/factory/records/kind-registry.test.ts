/** A kind schema outside the forms is refused with its pointer (K1, K2). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	LINK_SCHEMA,
	NOTE_SCHEMA,
	TEST_KINDS,
	TEXT_REF,
	testKindSchemaOf,
} from './__tests__/test-kinds.constants.ts'
import { kindRegistryFaultsOf, stringFaultsOf } from './kind-registry.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema } from '../json-schema/json-schema.types.ts'

const LABEL = 'note-1.schema.json'

/** The note schema with other root keywords or properties. */
function noteWith(params: {
	root: JsonSchema
	properties: Record<string, JsonSchema>
}): JsonSchema {
	const { root, properties } = params
	return {
		...NOTE_SCHEMA,
		...root,
		properties: { ...(NOTE_SCHEMA.properties as Record<string, JsonSchema>), ...properties },
	}
}

/** The note schema whose body holds one field of this form. */
function noteWithField(field: JsonSchema): JsonSchema {
	return testKindSchemaOf({
		kind: 'note',
		version: 1,
		visibility: 'shared',
		body: { type: 'object', additionalProperties: false, properties: { field } },
	})
}

function envelopeSchema(): JsonSchema {
	const file = join(import.meta.dirname, 'record-envelope.schema.json')
	return JSON.parse(readFileSync(file, 'utf8')) as JsonSchema
}

/** The note schema whose body refers to a local def of this form. */
function noteWithDef(def: JsonSchema): JsonSchema {
	return { ...noteWithField({ $ref: '#/$defs/entry' }), $defs: { entry: def } }
}

/** The note schema without this root property. */
function noteWithout(name: string): JsonSchema {
	const properties = { ...(NOTE_SCHEMA.properties as Record<string, JsonSchema>) }
	delete properties[name]
	return { ...NOTE_SCHEMA, required: ['kind', 'kindVersion', 'body'], properties }
}

/** Where each fault is, without its words. */
function placesOf(faults: readonly { schema: string; pointer: string }[]): unknown {
	return faults.map(function placeOf({ schema, pointer }) {
		return { schema, pointer }
	})
}

describe('kindRegistryFaultsOf', () => {
	it.each<{ name: string; schema: JsonSchema; pointer: string }>([
		{
			name: 'K1: a bare string',
			schema: noteWithField({ type: 'string' }),
			pointer: '/properties/body/properties/field',
		},
		{
			name: 'K1: a bare string in a list',
			schema: noteWithField({ type: 'array', items: { type: 'string' } }),
			pointer: '/properties/body/properties/field/items',
		},
		{
			name: 'K1: a field of no type, so a string too',
			schema: noteWithField({}),
			pointer: '/properties/body/properties/field',
		},
		{
			name: 'K1: a bare string in a local def',
			schema: noteWithDef({ type: 'string' }),
			pointer: '/$defs/entry',
		},
		{
			name: 'K1: a map of texts, its keys unchecked',
			schema: noteWithField({ type: 'object', additionalProperties: TEXT_REF }),
			pointer: '/properties/body/properties/field',
		},
		{
			name: 'K1: a map of integers, its keys unchecked',
			schema: noteWithField({ type: 'object', additionalProperties: { type: 'integer' } }),
			pointer: '/properties/body/properties/field',
		},
		{
			name: 'K1: a pattern with no type, so any object or list',
			schema: noteWithField({ pattern: '^[a-z]+$' }),
			pointer: '/properties/body/properties/field',
		},
		{
			name: 'K1: oneOf over an object inside an allOf part of a nested oneOf',
			schema: noteWithField({
				oneOf: [
					{ type: 'null' },
					{
						oneOf: [
							{
								allOf: [
									{ type: 'object', additionalProperties: false, properties: { a: TEXT_REF } },
								],
							},
						],
					},
				],
			}),
			pointer: '/properties/body/properties/field/oneOf',
		},
		{
			name: 'K1: oneOf over an object def whose name is escaped',
			schema: {
				...noteWithField({ oneOf: [{ type: 'null' }, { $ref: '#/$defs/a~1b' }] }),
				$defs: { 'a/b': { type: 'object', additionalProperties: false, properties: {} } },
			},
			pointer: '/properties/body/properties/field/oneOf',
		},
		{
			name: 'K1: a bare string beside null',
			schema: noteWithField({ oneOf: [{ type: 'null' }, { type: 'string' }] }),
			pointer: '/properties/body/properties/field/oneOf/1',
		},
		{
			name: 'K1: a bare string in an allOf part',
			schema: noteWithField({ allOf: [{ type: 'string' }] }),
			pointer: '/properties/body/properties/field/allOf/0',
		},
		{
			name: 'K1: a string with a length only',
			schema: noteWithField({ type: 'string', minLength: 1 }),
			pointer: '/properties/body/properties/field',
		},
		{
			name: 'K1: an open object deeper in the body',
			schema: noteWithField({ type: 'array', items: { type: 'object', properties: {} } }),
			pointer: '/properties/body/properties/field/items',
		},
		{
			name: 'K1: no visibility',
			schema: noteWithout('visibility'),
			pointer: '/properties/visibility',
		},
		{
			name: 'K1: no subject kinds',
			schema: noteWithout('subject'),
			pointer: '/properties/subject',
		},
		{
			name: 'K1: visibility as an enum',
			schema: noteWith({ root: {}, properties: { visibility: { enum: ['shared', 'local'] } } }),
			pointer: '/properties/visibility',
		},
		{
			name: 'K1: a closed root',
			schema: noteWith({ root: { additionalProperties: false }, properties: {} }),
			pointer: '/additionalProperties',
		},
		{
			name: 'K1: an open body',
			schema: noteWith({
				root: {},
				properties: { body: { type: 'object', properties: { title: TEXT_REF } } },
			}),
			pointer: '/properties/body',
		},
		{
			name: 'K1: oneOf over objects',
			schema: noteWithField({
				oneOf: [
					{ type: 'object', additionalProperties: false, properties: { a: TEXT_REF } },
					{ type: 'object', additionalProperties: false, properties: { b: TEXT_REF } },
				],
			}),
			pointer: '/properties/body/properties/field/oneOf',
		},
		{
			name: 'K1: the const of another kind',
			schema: noteWith({ root: {}, properties: { kind: { const: 'memo' } } }),
			pointer: '/properties/kind',
		},
		{
			name: 'K1: the const of another version',
			schema: noteWith({ root: {}, properties: { kindVersion: { const: 2 } } }),
			pointer: '/properties/kindVersion',
		},
	])('$name → refused with its pointer', ({ schema, pointer }) => {
		expect(placesOf(kindRegistryFaultsOf({ registry: { note: { 1: schema } } }))).toEqual([
			{ schema: LABEL, pointer },
		])
	})

	it("'K1: a bare string in a map' → refused with its pointer", () => {
		const schema = noteWithField({ type: 'object', additionalProperties: { type: 'string' } })

		expect(placesOf(kindRegistryFaultsOf({ registry: { note: { 1: schema } } }))).toEqual([
			{ schema: LABEL, pointer: '/properties/body/properties/field/additionalProperties' },
			{ schema: LABEL, pointer: '/properties/body/properties/field' },
		])
	})

	it('K2: the three test kinds → no fault', () => {
		expect(kindRegistryFaultsOf({ registry: TEST_KINDS })).toEqual([])
	})

	it('K2: a reference and constrained strings in a kind → no fault', () => {
		const field = { type: 'array', items: { type: 'string', pattern: '^[a-z]+$' } }

		expect(
			kindRegistryFaultsOf({
				registry: { note: { 1: noteWithField(field) }, link: { 1: LINK_SCHEMA } },
			}),
		).toEqual([])
	})

	it('K2: oneOf over a list of objects is refused; a def that is a list of itself is not, and ends', () => {
		const listOfObjects = noteWithField({
			oneOf: [
				{ type: 'null' },
				{
					type: 'array',
					items: { type: 'object', additionalProperties: false, properties: { a: TEXT_REF } },
				},
			],
		})
		const recursiveList = {
			...noteWithField({ oneOf: [{ type: 'null' }, { $ref: '#/$defs/tree' }] }),
			$defs: { tree: { type: 'array', items: { $ref: '#/$defs/tree' } } },
		}

		expect(
			[listOfObjects, recursiveList].map((schema) =>
				placesOf(kindRegistryFaultsOf({ registry: { note: { 1: schema } } })),
			),
		).toEqual([[{ schema: LABEL, pointer: '/properties/body/properties/field/oneOf' }], []])
	})
})

describe('stringFaultsOf', () => {
	it('K2: the envelope file under the string rule → no fault', () => {
		expect(
			stringFaultsOf({ label: 'record-envelope.schema.json', schema: envelopeSchema() }),
		).toEqual([])
	})

	it('K2: a bare string outside the marked defs → a fault', () => {
		const schema = { type: 'object', properties: { note: { type: ['string', 'null'] } } }

		expect(placesOf(stringFaultsOf({ label: 'a.schema.json', schema }))).toEqual([
			{ schema: 'a.schema.json', pointer: '/properties/note' },
		])
	})
})
