/**
 * The type modules generated from schemas, per construct of the supported subset. The expected texts are the
 * generator's own output, before any formatter, written in the repository's format (tabs, no semicolons, single
 * quotes) so the formatted module equals them: a module is the header line, a blank line, the imports and a blank
 * line when there are any, then the root type and each def, one blank line between them, a final newline.
 *
 * Objects: an object type with members is a block, one member per line, between `{` and `}` on lines of their own.
 * Two shapes stay on one line: the typed map (`{ readonly [key: string]: T }`) and an inline object that is a part
 * of an intersection inside a list item (`readonly (Ref & { code: 'x' })[]`; only a single member is pinned).
 * A root with a title and a description gets one comment: the title, an empty comment line, the description.
 */
import { schemaTypeModulesOf } from './schema-types.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchemas, SchemaTypeModule, SchemaTypeTarget } from './json-schema.types.ts'

type ExpectedModule = {
	/** The schema file the module comes from. */
	basename: string
	/** The imported names, one `import type` line per entry. */
	imports?: { stem: string; names: string[] }[]
	/** The root type and the defs, as written between the blank lines of the module. */
	body: string
}

type ConstructCase = {
	name: string
	schemas: JsonSchemas
	modules: ExpectedModule[]
}

/** What `action` throws (undefined when it does not), for an assertion on the error's message. */
function thrownBy(action: () => unknown): Error | undefined {
	try {
		action()
	} catch (error) {
		return error as Error
	}
	return undefined
}

const HEADERS: Record<SchemaTypeTarget, string> = {
	source: '// Generated from {basename} by npm run schema:generate. Do not edit.',
	declaration: '// Generated from {basename} by @dialecte/cli. Do not edit.',
}

/** The path a module of `basename` is written to. */
function pathOf(params: { basename: string; target: SchemaTypeTarget }): string {
	const stem = params.basename.replace('.schema.json', '')
	return params.target === 'source'
		? `src/factory/json-schema/generated/${stem}.schema.generated.ts`
		: `${stem}.schema.d.ts`
}

/** The import line of `names` from the module of `stem`. */
function importLineOf(params: { stem: string; names: string[]; target: SchemaTypeTarget }): string {
	const specifier =
		params.target === 'source'
			? `./${params.stem}.schema.generated.ts`
			: `./${params.stem}.schema.js`
	return `import type { ${params.names.join(', ')} } from '${specifier}'`
}

/** The modules `expected` describes, as the generator writes them for `target`. */
function expectedModulesOf(params: {
	expected: ExpectedModule[]
	target: SchemaTypeTarget
}): SchemaTypeModule[] {
	const { expected, target } = params
	return expected.map(function moduleOf(module): SchemaTypeModule {
		const imports = (module.imports ?? []).map(function lineOf(entry) {
			return importLineOf({ stem: entry.stem, names: entry.names, target })
		})
		const head = HEADERS[target].replace('{basename}', module.basename)
		const parts = [head, ...(imports.length ? [imports.join('\n')] : []), module.body]
		return { path: pathOf({ basename: module.basename, target }), text: `${parts.join('\n\n')}\n` }
	})
}

/** What the generator gives for `schemas` in each target, as one value to compare; what it threw when it threw. */
function generatedOf(
	schemas: JsonSchemas,
): Record<SchemaTypeTarget, SchemaTypeModule[]> | { thrown: string } {
	try {
		return {
			source: schemaTypeModulesOf({ schemas, target: 'source' }),
			declaration: schemaTypeModulesOf({ schemas, target: 'declaration' }),
		}
	} catch (error) {
		return { thrown: String(error) }
	}
}

const CONSTRUCT_CASES: ConstructCase[] = [
	{
		name: 'a closed object root with a title, a description, a required and an optional property -> a type with JSDoc, name: T and name?: T',
		schemas: {
			'sample.schema.json': {
				$schema: 'https://json-schema.org/draft/2020-12/schema',
				$id: 'sample.schema.json',
				title: 'A sample.',
				type: 'object',
				additionalProperties: false,
				required: ['name'],
				properties: {
					name: { type: 'string', description: 'The name.' },
					count: { type: 'integer' },
				},
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'/** A sample. */',
					'export type Sample = {',
					'\t/** The name. */',
					'\tname: string',
					'\tcount?: number',
					'}',
				].join('\n'),
			},
		],
	},
	{
		name: 'an object with additionalProperties absent -> its properties and an unknown index signature',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				required: ['a'],
				properties: { a: { type: 'string' } },
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: ['export type Sample = {', '\ta: string', '\t[key: string]: unknown', '}'].join('\n'),
			},
		],
	},
	{
		name: 'an object with additionalProperties true -> its properties and an unknown index signature',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: true,
				properties: { a: { type: 'string' } },
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: ['export type Sample = {', '\ta?: string', '\t[key: string]: unknown', '}'].join(
					'\n',
				),
			},
		],
	},
	{
		name: 'an object whose additionalProperties is a schema, no properties -> a typed readonly map',
		schemas: {
			'sample.schema.json': { type: 'object', additionalProperties: { type: 'number' } },
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: 'export type Sample = { readonly [key: string]: number }',
			},
		],
	},
	{
		name: 'arrays, an enum item, maxItems 0 and the empty schema -> readonly T[], a parenthesised union item, readonly [] and unknown',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: false,
				required: ['tags', 'kinds', 'none', 'any'],
				properties: {
					tags: { type: 'array', items: { type: 'string' } },
					kinds: { type: 'array', items: { enum: ['a', 'b'] } },
					none: { type: 'array', maxItems: 0 },
					any: {},
				},
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'export type Sample = {',
					'\ttags: readonly string[]',
					"\tkinds: readonly ('a' | 'b')[]",
					'\tnone: readonly []',
					'\tany: unknown',
					'}',
				].join('\n'),
			},
		],
	},
	{
		name: 'a nested closed object and a nested map property -> an inline object block and an inline readonly map',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: false,
				required: ['nested', 'map'],
				properties: {
					nested: {
						type: 'object',
						additionalProperties: false,
						required: ['inner'],
						properties: { inner: { type: 'boolean' } },
					},
					map: { type: 'object', additionalProperties: { type: 'number' } },
				},
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'export type Sample = {',
					'\tnested: {',
					'\t\tinner: boolean',
					'\t}',
					'\tmap: { readonly [key: string]: number }',
					'}',
				].join('\n'),
			},
		],
	},
	{
		name: 'an allOf of a closed part and an open part -> an intersection, the open part without an index signature',
		schemas: {
			'sample.schema.json': {
				allOf: [
					{
						type: 'object',
						additionalProperties: false,
						required: ['a'],
						properties: { a: { type: 'string' } },
					},
					{ type: 'object', properties: { b: { type: 'number' } } },
				],
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: ['export type Sample = {', '\ta: string', '} & {', '\tb?: number', '}'].join('\n'),
			},
		],
	},
	{
		name: 'an allOf of two $ref parts -> an intersection of their types',
		schemas: {
			'sample.schema.json': {
				allOf: [{ $ref: '#/$defs/a' }, { $ref: '#/$defs/b' }],
				$defs: { a: { type: 'string' }, b: { type: 'number' } },
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'export type Sample = SampleA & SampleB',
					'export type SampleA = string',
					'export type SampleB = number',
				].join('\n\n'),
			},
		],
	},
	{
		name: 'required names with no properties entry -> name: unknown after the listed properties, in required order',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: false,
				required: ['kind', 'a', 'other'],
				properties: { a: { type: 'string' }, b: { type: 'string' } },
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'export type Sample = {',
					'\ta: string',
					'\tb?: string',
					'\tkind: unknown',
					'\tother: unknown',
					'}',
				].join('\n'),
			},
		],
	},
	{
		name: 'a oneOf root over two defs declared out of order -> a union, then the defs in code-unit order of their keys',
		schemas: {
			'sample.schema.json': {
				oneOf: [{ $ref: '#/$defs/a' }, { $ref: '#/$defs/b' }],
				$defs: { b: { type: 'string' }, a: { type: 'number' } },
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'export type Sample = SampleA | SampleB',
					'export type SampleA = number',
					'export type SampleB = string',
				].join('\n\n'),
			},
		],
	},
	{
		name: 'enum, const and type arrays -> literal unions, literals, and a union of the types (integer is number)',
		schemas: {
			'sample.schema.json': {
				type: 'string',
				$defs: {
					enumLiteral: { enum: ['one', 'two', 3, true, null] },
					constString: { const: 'x' },
					constNumber: { const: 7 },
					typeUnion: { type: ['string', 'null'] },
					wholeNumber: { type: ['integer', 'boolean'] },
				},
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'export type Sample = string',
					'export type SampleConstNumber = 7',
					"export type SampleConstString = 'x'",
					"export type SampleEnumLiteral = 'one' | 'two' | 3 | true | null",
					'export type SampleTypeUnion = string | null',
					'export type SampleWholeNumber = number | boolean',
				].join('\n\n'),
			},
		],
	},
	{
		name: 'a multi-word basename and camelCase def keys -> the root and each def named in PascalCase, the def prefixed by the root name',
		schemas: {
			'orchestrate-person-lines.schema.json': {
				type: 'string',
				$defs: { readiness: { type: 'string' }, changeRequest: { type: 'string' } },
			},
		},
		modules: [
			{
				basename: 'orchestrate-person-lines.schema.json',
				body: [
					'export type OrchestratePersonLines = string',
					'export type OrchestratePersonLinesChangeRequest = string',
					'export type OrchestratePersonLinesReadiness = string',
				].join('\n\n'),
			},
		],
	},
	{
		name: 'a def with a description and a property with one -> JSDoc on the def type and on the property',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: false,
				required: ['lane'],
				properties: { lane: { $ref: '#/$defs/lane', description: 'Where it runs.' } },
				$defs: { lane: { type: 'string', description: 'A lane.' } },
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					['export type Sample = {', '\t/** Where it runs. */', '\tlane: SampleLane', '}'].join(
						'\n',
					),
					['/** A lane. */', 'export type SampleLane = string'].join('\n'),
				].join('\n\n'),
			},
		],
	},
	{
		name: 'a sibling $ref and a sibling $ref to a def -> an import of the sibling type and of its def, the modules in basename order',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: false,
				required: ['other', 'lane'],
				properties: {
					other: { $ref: 'other.schema.json' },
					lane: { $ref: 'other.schema.json#/$defs/lane' },
				},
			},
			'other.schema.json': { type: 'string', $defs: { lane: { type: 'number' } } },
		},
		modules: [
			{
				basename: 'other.schema.json',
				body: ['export type Other = string', 'export type OtherLane = number'].join('\n\n'),
			},
			{
				basename: 'sample.schema.json',
				imports: [{ stem: 'other', names: ['Other', 'OtherLane'] }],
				body: ['export type Sample = {', '\tother: Other', '\tlane: OtherLane', '}'].join('\n'),
			},
		],
	},
	{
		name: 'an array with $ref items and maxItems 0 -> readonly [], the items type not used',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: false,
				required: ['notes'],
				properties: {
					notes: { type: 'array', items: { $ref: '#/$defs/x' }, maxItems: 0 },
				},
				$defs: { x: { type: 'string' } },
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					['export type Sample = {', '\tnotes: readonly []', '}'].join('\n'),
					'export type SampleX = string',
				].join('\n\n'),
			},
		],
	},
	{
		name: 'array items that are an allOf of a $ref and an open part with no type -> readonly (Ref & { code: literal })[]',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: false,
				required: ['notes'],
				properties: {
					notes: {
						type: 'array',
						items: {
							allOf: [
								{ $ref: '#/$defs/damage' },
								{ required: ['code'], properties: { code: { const: 'state-missing' } } },
							],
						},
					},
				},
				$defs: {
					damage: {
						type: 'object',
						additionalProperties: false,
						required: ['code'],
						properties: { code: { type: 'string' } },
					},
				},
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					[
						'export type Sample = {',
						"\tnotes: readonly (SampleDamage & { code: 'state-missing' })[]",
						'}',
					].join('\n'),
					['export type SampleDamage = {', '\tcode: string', '}'].join('\n'),
				].join('\n\n'),
			},
		],
	},
	{
		name: 'an optional property before required ones, and a required order unlike the properties order -> the properties in schema order',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: false,
				required: ['second', 'req'],
				properties: {
					opt: { type: 'string' },
					req: { type: 'string' },
					second: { type: 'number' },
				},
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'export type Sample = {',
					'\topt?: string',
					'\treq: string',
					'\tsecond: number',
					'}',
				].join('\n'),
			},
		],
	},
	{
		name: 'def keys Zed and alpha -> SampleZed before SampleAlpha, code-unit order of the keys',
		schemas: {
			'sample.schema.json': {
				type: 'string',
				$defs: { alpha: { type: 'string' }, Zed: { type: 'string' } },
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'export type Sample = string',
					'export type SampleZed = string',
					'export type SampleAlpha = string',
				].join('\n\n'),
			},
		],
	},
	{
		name: 'enum or const beside type -> the literal wins, not the type',
		schemas: {
			'sample.schema.json': {
				type: 'string',
				$defs: {
					whole: { type: 'integer', enum: [1] },
					text: { type: 'string', const: 'a' },
				},
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'export type Sample = string',
					"export type SampleText = 'a'",
					'export type SampleWhole = 1',
				].join('\n\n'),
			},
		],
	},
	{
		name: 'an open object with no properties -> only the unknown index signature',
		schemas: { 'sample.schema.json': { type: 'object', additionalProperties: true } },
		modules: [
			{
				basename: 'sample.schema.json',
				body: ['export type Sample = {', '\t[key: string]: unknown', '}'].join('\n'),
			},
		],
	},
	{
		name: 'an open object whose required name has no property -> name: unknown, then the index signature',
		schemas: { 'sample.schema.json': { type: 'object', required: ['kind'] } },
		modules: [
			{
				basename: 'sample.schema.json',
				body: ['export type Sample = {', '\tkind: unknown', '\t[key: string]: unknown', '}'].join(
					'\n',
				),
			},
		],
	},
	{
		name: 'a property oneOf of null and a $ref, and one of an enum and null -> unparenthesised unions in branch order',
		schemas: {
			'sample.schema.json': {
				type: 'object',
				additionalProperties: false,
				required: ['a', 'b'],
				properties: {
					a: { oneOf: [{ type: 'null' }, { $ref: '#/$defs/x' }] },
					b: { oneOf: [{ enum: ['low', 'medium', 'high'] }, { type: 'null' }] },
				},
				$defs: { x: { type: 'string' } },
			},
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					[
						'export type Sample = {',
						'\ta: null | SampleX',
						"\tb: 'low' | 'medium' | 'high' | null",
						'}',
					].join('\n'),
					'export type SampleX = string',
				].join('\n\n'),
			},
		],
	},
	{
		name: 'a root with a title and a description -> one JSDoc: the title, an empty line, the description',
		schemas: {
			'sample.schema.json': { title: 'A title.', description: 'A description.', type: 'string' },
		},
		modules: [
			{
				basename: 'sample.schema.json',
				body: [
					'/**',
					' * A title.',
					' *',
					' * A description.',
					' */',
					'export type Sample = string',
				].join('\n'),
			},
		],
	},
]

describe('schemaTypeModulesOf: one construct per case (T-5)', () => {
	it.each(CONSTRUCT_CASES)('$name', (testCase) => {
		expect(generatedOf(testCase.schemas)).toEqual({
			source: expectedModulesOf({ expected: testCase.modules, target: 'source' }),
			declaration: expectedModulesOf({ expected: testCase.modules, target: 'declaration' }),
		})
	})
})

describe('schemaTypeModulesOf: a generated-name clash (matrix 15)', () => {
	const LOCAL: JsonSchemas = {
		'sample.schema.json': {
			type: 'string',
			$defs: { 'lane-item': { type: 'string' }, laneItem: { type: 'string' } },
		},
	}
	const IMPORTED: JsonSchemas = {
		'a.schema.json': {
			type: 'object',
			additionalProperties: false,
			required: ['x'],
			properties: { x: { $ref: 'a-b.schema.json' } },
			$defs: { b: { type: 'string' } },
		},
		'a-b.schema.json': { type: 'string' },
	}

	it.each<{ name: string; schemas: JsonSchemas; target: SchemaTypeTarget; message: string }>([
		{
			name: 'source target, two def keys naming one type',
			schemas: LOCAL,
			target: 'source',
			message: 'sample.schema.json: SampleLaneItem names both def "lane-item" and def "laneItem"',
		},
		{
			name: 'declaration target, two def keys naming one type',
			schemas: LOCAL,
			target: 'declaration',
			message: 'sample.schema.json: SampleLaneItem names both def "lane-item" and def "laneItem"',
		},
		{
			name: 'source target, a def named as an imported root',
			schemas: IMPORTED,
			target: 'source',
			message: 'a.schema.json: AB names both def "b" and the root of a-b.schema.json',
		},
		{
			name: 'declaration target, a def named as an imported root',
			schemas: IMPORTED,
			target: 'declaration',
			message: 'a.schema.json: AB names both def "b" and the root of a-b.schema.json',
		},
	])('$name -> throws an Error with the exact message', (testCase) => {
		const thrown = thrownBy(() =>
			schemaTypeModulesOf({ schemas: testCase.schemas, target: testCase.target }),
		)

		expect({ isError: thrown instanceof Error, message: thrown?.message }).toEqual({
			isError: true,
			message: testCase.message,
		})
	})
})

describe('schemaTypeModulesOf: a second run (matrix 20)', () => {
	const SCHEMAS: JsonSchemas = {
		'sample.schema.json': {
			type: 'object',
			additionalProperties: false,
			required: ['other'],
			properties: { other: { $ref: 'other.schema.json' } },
			$defs: { zeta: { type: 'string' }, alpha: { type: 'number' } },
		},
		'other.schema.json': { type: 'string' },
	}
	const REVERSED: JsonSchemas = {
		'other.schema.json': SCHEMAS['other.schema.json'],
		'sample.schema.json': SCHEMAS['sample.schema.json'],
	}

	it.each<SchemaTypeTarget>(['source', 'declaration'])(
		'the same schemas twice, target %s -> byte-identical modules',
		(target) => {
			expect(schemaTypeModulesOf({ schemas: SCHEMAS, target })).toEqual(
				schemaTypeModulesOf({ schemas: SCHEMAS, target }),
			)
		},
	)

	it('the same schemas given in another key order -> the same modules', () => {
		expect(schemaTypeModulesOf({ schemas: REVERSED, target: 'source' })).toEqual(
			schemaTypeModulesOf({ schemas: SCHEMAS, target: 'source' }),
		)
	})

	it('two schemas -> one module each, at its own path, in basename order', () => {
		expect(
			schemaTypeModulesOf({ schemas: SCHEMAS, target: 'source' }).map(
				function pathOfModule(module) {
					return module.path
				},
			),
		).toEqual([
			'src/factory/json-schema/generated/other.schema.generated.ts',
			'src/factory/json-schema/generated/sample.schema.generated.ts',
		])
	})
})
