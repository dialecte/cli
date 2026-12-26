/** The registry pinned (keys, layers, overrides) and the check of each key; the two schemas name exactly its keys. */
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { schemaFaultsOf } from '../../factory/json-schema/schema-faults.ts'
import { TIER_NAMES, VENDOR_IDS } from '../models/model-tiers.constants.ts'
import { shippedSchemaFilesOf } from '../release/shipped-schemas.ts'
import { CONFIG_KEYS } from './config-keys.constants.ts'

import { describe, expect, it } from 'vitest'

type Schema = { properties: Record<string, unknown>; additionalProperties?: unknown }

const PROJECT_KEYS = [
	'profile',
	'baseBranch',
	'gate',
	'contrib',
	'tdd',
	'references',
	'mutation',
	'generatedDocs',
	'risk',
	'rebuiltIgnored',
	'tsconfig',
	'namespace',
	'entry',
	'constantsDir',
	'out',
	'changelog',
]
const PERSONAL_KEYS = [
	'editor',
	'host',
	'load',
	'personProcesses',
	'forbiddenWords',
	'consumerNames',
	'corpora',
	'models',
]

const NARROWED_SOURCES: Record<string, string[]> = {
	forbiddenWords: ['personal', 'repo', 'flag'],
	consumerNames: ['personal', 'repo', 'flag'],
	corpora: ['personal'],
}

const PINNED = [
	...PROJECT_KEYS.map((key) => ({ key, layer: 'project', sources: undefined })),
	...PERSONAL_KEYS.map((key) => ({ key, layer: 'personal', sources: NARROWED_SOURCES[key] })),
	{ key: 'hotFileOwners', layer: 'policy', sources: undefined },
]

/** A valid value, a wrong shape and the exact problem that shape is described by (a key with several checks has several rows). */
const CHECK_ROWS: { key: string; valid: unknown; wrong: unknown; problem: string }[] = [
	{ key: 'profile', valid: 'contributor', wrong: 3, problem: 'must be a text' },
	{ key: 'baseBranch', valid: 'main', wrong: 3, problem: 'must be a text' },
	{ key: 'generatedDocs', valid: ['a'], wrong: 'a', problem: 'must be a list of texts' },
	{ key: 'rebuiltIgnored', valid: ['a'], wrong: 'a', problem: 'must be a list of texts' },
	{ key: 'tsconfig', valid: 'tsconfig.json', wrong: 3, problem: 'must be a text' },
	{ key: 'namespace', valid: 'demo', wrong: 3, problem: 'must be a text' },
	{ key: 'entry', valid: 'src/index.ts', wrong: 3, problem: 'must be a text' },
	{ key: 'constantsDir', valid: 'src', wrong: 3, problem: 'must be a text' },
	{ key: 'out', valid: 'dist', wrong: 3, problem: 'must be a text' },
	{
		key: 'load',
		valid: { budget: 4 },
		wrong: { budget: 1.5 },
		problem: 'budget must be a whole number of 1 or more',
	},
	{ key: 'gate', valid: { fast: ['check'] }, wrong: [], problem: 'must be a mapping' },
	{ key: 'gate', valid: { fast: ['check'] }, wrong: null, problem: 'must be a mapping' },
	{
		key: 'references',
		valid: { allow: ['a'], patterns: ['b'] },
		wrong: { allow: 'x' },
		problem: 'allow must be a list of texts',
	},
	{
		key: 'references',
		valid: { allow: ['a'], patterns: ['b'] },
		wrong: { patterns: 'x' },
		problem: 'patterns must be a list of texts',
	},
	{
		key: 'load',
		valid: { budget: 4 },
		wrong: { budget: 0 },
		problem: 'budget must be a whole number of 1 or more',
	},
	{ key: 'editor', valid: 'zed', wrong: 3, problem: 'must be a text' },
	{ key: 'host', valid: 'github', wrong: 3, problem: 'must be a text' },
	{
		key: 'host',
		valid: 'github',
		wrong: 'gitlab',
		problem: 'must be one of the known vendors: github',
	},
	{ key: 'personProcesses', valid: ['zsh'], wrong: 'zsh', problem: 'must be a list of texts' },
	{ key: 'forbiddenWords', valid: ['a'], wrong: [1], problem: 'must be a list of texts' },
	{ key: 'consumerNames', valid: ['a'], wrong: 'a', problem: 'must be a list of texts' },
	{
		key: 'corpora',
		valid: { a: { xsd: '/x', instances: '/y' } },
		wrong: { a: { instances: '/x' } },
		problem: "corpus 'a' needs xsd, the path of its XSD",
	},
	{ key: 'gate', valid: { fast: ['check'] }, wrong: 'fast', problem: 'must be a mapping' },
	{
		key: 'contrib',
		valid: { docs: 'doc:build' },
		wrong: 'doc:build',
		problem: 'must be a mapping',
	},
	{ key: 'tdd', valid: { runner: 'vitest' }, wrong: 'vitest', problem: 'must be a mapping' },
	{ key: 'mutation', valid: {}, wrong: 'x', problem: 'must be a mapping' },
	{ key: 'risk', valid: {}, wrong: 'x', problem: 'must be a mapping' },
]

/** The rows with a readable, unique name: the key and the wrong value. */
const CHECKS = CHECK_ROWS.map((row) => ({
	...row,
	name: `${row.key} ${JSON.stringify(row.wrong)}`,
}))

/** A text planted in every refused table: no problem may print it. */
const PLANTED = 'zzplanted'

/** The accepted row of one vendor and tier; one of them names an effort. */
function acceptedRowOf(params: { vendor: string; tier: string }): {
	model: string
	effort?: string
} {
	const model = `${params.vendor} ${params.tier}`
	const namesEffort = params.vendor === 'openai' && params.tier === 'strong'
	return namesEffort ? { model, effort: 'high' } : { model }
}

/** Every vendor with every tier. */
const TABLE = Object.fromEntries(
	VENDOR_IDS.map((vendor) => [
		vendor,
		Object.fromEntries(TIER_NAMES.map((tier) => [tier, acceptedRowOf({ vendor, tier })])),
	]),
)

/** `{ anthropic: { strong: row } }`. */
function strongOf(row: unknown): unknown {
	return { anthropic: { strong: row } }
}

/** One refused shape of `models` each, with the exact problem it is described by. */
const MODELS_ROWS: { name: string; wrong: unknown; problem: string }[] = [
	{ name: 'not a mapping', wrong: PLANTED, problem: 'must be a mapping of vendors' },
	{
		name: 'an unknown vendor',
		wrong: { [PLANTED]: {} },
		problem: 'has a vendor outside the known ones (anthropic, openai, google, microsoft)',
	},
	{
		name: 'a vendor that is a text',
		wrong: { anthropic: PLANTED },
		problem: "vendor 'anthropic' must be a mapping of tiers",
	},
	{
		name: 'a vendor that is null',
		wrong: { anthropic: null },
		problem: "vendor 'anthropic' must be a mapping of tiers",
	},
	{
		name: 'an unknown tier',
		wrong: { anthropic: { [PLANTED]: { model: PLANTED } } },
		problem:
			"vendor 'anthropic' has a tier outside the known ones (fast, standard, strong, frontier)",
	},
	{
		name: 'a tier that is a text',
		wrong: strongOf(PLANTED),
		problem: "tier 'anthropic.strong' must be a mapping of model and effort",
	},
	{
		name: 'no model',
		wrong: strongOf({ effort: PLANTED }),
		problem: "tier 'anthropic.strong' needs model, the name of a model",
	},
	{
		name: 'an empty model',
		wrong: strongOf({ model: '', effort: PLANTED }),
		problem: "tier 'anthropic.strong' model must not be empty",
	},
	{
		name: 'a non-text model',
		wrong: strongOf({ model: 3, effort: PLANTED }),
		problem: "tier 'anthropic.strong' model must be a text",
	},
	{
		name: 'a non-text effort',
		wrong: strongOf({ model: PLANTED, effort: 3 }),
		problem: "tier 'anthropic.strong' effort must be a text",
	},
	{
		name: 'an unknown field',
		wrong: strongOf({ model: PLANTED, [PLANTED]: PLANTED }),
		problem: "tier 'anthropic.strong' has a field outside the allowed ones (model, effort)",
	},
]

/** The registry's `models` entry. */
function modelsSpecOf(): (typeof CONFIG_KEYS)[number] | undefined {
	return CONFIG_KEYS.find((candidate) => candidate.key === ('models' as string))
}

/** Whether each place that reads `models` accepts `value`: the registry check, then the three schema places. */
function acceptedBy(value: unknown): Record<string, boolean> {
	const spec = modelsSpecOf()
	const yml = readSchema('./config-yml.schema.json')
	const local = readSchema('./dialecterc-local.schema.json')
	function holds(params: { schema: Schema; document: unknown }): boolean {
		const { schema, document } = params
		const schemas = { 'under-test.schema.json': schema }
		return schemaFaultsOf({ value: document, schema, schemas }).length === 0
	}
	return {
		registry: spec !== undefined && spec.problemOf(value) === undefined,
		configYml: holds({ schema: yml, document: { schema: 1, models: value } }),
		reposEntry: holds({
			schema: yml,
			document: { schema: 1, repos: { 'host/owner/repo': { models: value } } },
		}),
		localFile: holds({ schema: local, document: { schema: 1, models: value } }),
	}
}

/** The same verdict from every place that reads `models`. */
function verdictsOf(verdict: boolean): Record<string, boolean> {
	return { registry: verdict, configYml: verdict, reposEntry: verdict, localFile: verdict }
}

function readSchema(name: string): Schema {
	return JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8')) as Schema
}

describe('CONFIG_KEYS', () => {
	it('holds exactly the pinned keys, layers and overrides, no key with a variable', () => {
		expect(
			CONFIG_KEYS.map((spec) => ({
				key: spec.key,
				layer: spec.layer,
				sources: spec.sources,
				environment: spec.environment,
			})),
		).toEqual(PINNED.map((pinned) => ({ ...pinned, environment: undefined })))
	})

	it.each(CHECKS)(
		'$name: a valid value holds, a wrong shape is described by its exact problem',
		({ key, valid, wrong, problem }) => {
			const spec = CONFIG_KEYS.find((candidate) => candidate.key === key)

			expect([spec?.problemOf(valid), spec?.problemOf(wrong)]).toEqual([undefined, problem])
		},
	)
})

describe('CONFIG_KEYS models', () => {
	it('the description names the family limit', () => {
		const description = modelsSpecOf()?.description ?? ''

		expect(description).toMatch(/family/)
		expect(description).toMatch(/version/)
	})

	it.each(MODELS_ROWS)(
		'$name: a table holds, this shape is refused naming the field, never a value',
		({ wrong, problem }) => {
			const spec = modelsSpecOf()
			const described = spec?.problemOf(wrong)

			expect([spec?.problemOf(TABLE), described]).toEqual([undefined, problem])
			expect(described).not.toContain(PLANTED)
		},
	)
})

describe('the schemas', () => {
	it.each(MODELS_ROWS)(
		'models, $name: both settings schemas pass and fail as the registry check does',
		({ wrong }) => {
			expect([acceptedBy(TABLE), acceptedBy(wrong)]).toEqual([verdictsOf(true), verdictsOf(false)])
		},
	)

	it('every shipped schema has its bare file name as $id', () => {
		const root = join(import.meta.dirname, '..', '..', '..')
		const files = shippedSchemaFilesOf({ root })

		expect(
			files.map((file) => ({
				file: basename(file),
				id: (JSON.parse(readFileSync(file, 'utf8')) as { $id?: string }).$id,
			})),
		).toEqual(files.map((file) => ({ file: basename(file), id: basename(file) })))
	})

	it.each([
		{ file: './dialecterc.schema.json', keys: PROJECT_KEYS },
		{ file: './config-yml.schema.json', keys: [...PERSONAL_KEYS, 'repos'] },
	])('$file names schema plus the keys of its layer, nothing else allowed', ({ file, keys }) => {
		const schema = readSchema(file)

		expect([
			Object.keys(schema.properties).sort(),
			schema.properties.schema,
			schema.additionalProperties,
		]).toEqual([['schema', ...keys].sort(), { const: 1 }, false])
	})
})
