/** The settings classes: each key's effective layers, the registry rule, the new files' schemas. */
import { readFileSync } from 'node:fs'

import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { createConfigWorkspace } from '../../../test/config-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { CONFIG_KEYS } from './config-keys.constants.ts'
import { registryProblemsOf } from './registry-problems.ts'
import { resolveConfig } from './resolve-config.ts'
import { sourcesOf } from './sources-of.ts'

import { describe, expect, it } from 'vitest'

import type { ConfigWorkspace } from '../../../test/config-workspace.types.ts'
import type { ConfigContext, ConfigKeySpec } from './config.types.ts'

type Schema = {
	properties: Record<string, unknown>
	additionalProperties?: unknown
	required?: string[]
}

/** The context of a call on a workspace, on the host platform. */
function contextOf(workspace: ConfigWorkspace): ConfigContext {
	return {
		root: workspace.root,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	}
}

/** A key of a test registry: its class, its narrowing and its variable. */
function testKey(
	params: Partial<ConfigKeySpec> & Pick<ConfigKeySpec, 'key' | 'layer'>,
): ConfigKeySpec {
	return {
		description: 'a setting of the test',
		problemOf: () => undefined,
		...params,
	}
}

function readSchema(name: string): Schema {
	try {
		return JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8')) as Schema
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
		// a missing file reads as an empty schema, so the case fails on its assertion
		return {
			properties: {
				settings: { properties: {} },
				bounds: { additionalProperties: { properties: {} } },
			},
		}
	}
}

/** The keys of the registry whose class is `layer`. */
function keysOfClass(layer: ConfigKeySpec['layer']): string[] {
	return CONFIG_KEYS.filter((spec) => spec.layer === layer).map((spec) => spec.key)
}

const PERSONAL_NO_VARIABLE = ['personal', 'repo', 'local', 'flag']

describe('the effective layers of the registry keys', () => {
	it('every CONFIG_KEYS entry passes the registry rule', () => {
		expect(registryProblemsOf({ keys: CONFIG_KEYS })).toEqual([])
	})

	it.each([
		{ name: 'a project key', key: 'gate', layers: ['project'] },
		{ name: 'the new changelog key', key: 'changelog', layers: ['project'] },
		{
			name: 'a personal key on its class default',
			key: 'editor',
			layers: PERSONAL_NO_VARIABLE,
		},
		{
			name: 'a personal key on its class default (load)',
			key: 'load',
			layers: PERSONAL_NO_VARIABLE,
		},
		{
			name: 'a private list: no local file',
			key: 'forbiddenWords',
			layers: ['personal', 'repo', 'flag'],
		},
		{
			name: 'a private list: no local file (consumers)',
			key: 'consumerNames',
			layers: ['personal', 'repo', 'flag'],
		},
		{ name: 'a machine-wide key', key: 'corpora', layers: ['personal'] },
		{ name: 'a policy key', key: 'hotFileOwners', layers: ['policy'] },
	])('$name ($key) → its effective layers', ({ key, layers }) => {
		const spec = CONFIG_KEYS.find((candidate) => candidate.key === key)

		expect(spec === undefined ? undefined : sourcesOf(spec)).toEqual(layers)
	})

	it('a key naming a variable keeps environment, one that names none drops it', () => {
		const named = testKey({
			key: 'a',
			layer: 'personal',
			environment: 'DIALECTE_TEST_A',
		})
		const plain = testKey({ key: 'b', layer: 'personal' })

		expect([
			sourcesOf(named).includes('environment'),
			sourcesOf(plain).includes('environment'),
		]).toEqual([true, false])
	})
})

describe('the registry rule on a resolution', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{
			name: 'sources leaving the class',
			spec: testKey({ key: 'a', layer: 'personal', sources: ['project'] }),
			problem: 'sources project leave its class personal',
			project: undefined,
		},
		{
			name: 'an empty sources',
			spec: testKey({ key: 'a', layer: 'personal', sources: [] }),
			problem: 'sources is empty',
			project: undefined,
		},
		{
			name: 'a project key naming a variable',
			spec: testKey({ key: 'a', layer: 'project', environment: 'DIALECTE_TEST_A' }),
			problem:
				'names the variable DIALECTE_TEST_A but is a project setting: only a personal setting reads the environment',
			project: 'schema: 1\na: 1\n',
		},
		{
			name: 'environment in sources with no variable',
			spec: testKey({ key: 'a', layer: 'personal', sources: ['personal', 'environment'] }),
			problem: '',
			project: undefined,
		},
	])('$name → refused at the key registry, no value for it', ({ spec, problem, project }) => {
		const workspace = createConfigWorkspace({ project, personal: 'schema: 1\na: 1\n' })

		const resolved = resolveConfig({
			...contextOf(workspace),
			environment: { ...workspace.environment, DIALECTE_TEST_A: '7' },
			keys: [spec],
		})

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: expect.arrayContaining([
				{
					file: 'the key registry',
					line: 0,
					key: 'a',
					problem: expect.stringContaining(problem),
				},
			]),
			values: [],
		})
	})

	it('registryProblemsOf reports a breaking key as one finding at the key registry', () => {
		const keys = [testKey({ key: 'a', layer: 'personal', sources: [] })]

		expect(registryProblemsOf({ keys })).toEqual([
			{
				file: 'the key registry',
				line: 0,
				key: 'a',
				problem: expect.stringContaining('sources is empty'),
			},
		])
	})
})

describe('a policy key in the wrong file', { timeout: STORE_CASE_TIMEOUT }, () => {
	const keys = [testKey({ key: 'owners', layer: 'policy' })]

	it.each([
		{
			name: '.dialecterc',
			project: 'schema: 1\nowners: x\n',
			personal: undefined,
			file: 'projectFile',
			home: '.dialecterc',
		},
		{
			name: 'config.yml',
			project: undefined,
			personal: 'schema: 1\nowners: x\n',
			file: 'personalFile',
			home: 'the personal config.yml',
		},
	] as const)('in $name → refused on its line, naming the policy file', (row) => {
		const workspace = createConfigWorkspace({
			project: row.project,
			personal: row.personal,
		})

		const resolved = resolveConfig({ ...contextOf(workspace), keys })

		expect({
			refusals: resolved.refusals,
			values: resolved.values,
		}).toEqual({
			refusals: [
				{
					file: workspace[row.file],
					line: 2,
					key: 'owners',
					problem: `'owners' is a policy setting: it belongs in the policy file, not in ${row.home}`,
				},
			],
			values: [],
		})
	})
})

describe('changelog', () => {
	it('is a project key: asking holds, a text is not a mapping', () => {
		const spec = CONFIG_KEYS.find((candidate) => candidate.key === 'changelog')

		expect([spec?.layer, spec?.problemOf({ asking: ['a/'] }), spec?.problemOf('x')]).toEqual([
			'project',
			undefined,
			'must be a mapping',
		])
	})
})

describe('the schemas of the new files', () => {
	it('dialecterc-local.schema.json names schema plus the keys whose layers include local', () => {
		const schema = readSchema('./dialecterc-local.schema.json')

		expect({
			keys: CONFIG_KEYS.filter((spec) => sourcesOf(spec).includes('local'))
				.map((spec) => spec.key)
				.sort(),
			schema: schema.properties.schema,
			closed: schema.additionalProperties,
		}).toEqual({
			keys: Object.keys(schema.properties)
				.filter((name) => name !== 'schema')
				.sort(),
			schema: { const: 1 },
			closed: false,
		})
	})

	it('policy.schema.json: settings names exactly the policy keys, a bound allows max, min, oneOf only', () => {
		const schema = readSchema('./policy.schema.json')
		const settings = schema.properties.settings as Schema
		const bounds = schema.properties.bounds as { additionalProperties: Schema }

		expect({
			settings: Object.keys(settings.properties).sort(),
			settingsClosed: settings.additionalProperties,
			bound: Object.keys(bounds.additionalProperties.properties).sort(),
			boundClosed: bounds.additionalProperties.additionalProperties,
			required: schema.required,
			version: schema.properties.schema,
			closed: schema.additionalProperties,
			boundMinimum: (bounds.additionalProperties as { minProperties?: number }).minProperties,
			oneOf: (bounds.additionalProperties.properties.oneOf as Schema | undefined) ?? null,
		}).toEqual({
			settings: keysOfClass('policy').sort(),
			settingsClosed: false,
			bound: ['max', 'min', 'oneOf'],
			boundClosed: false,
			required: ['schema'],
			version: { const: 1 },
			closed: false,
			boundMinimum: 1,
			oneOf: {
				type: 'array',
				minItems: 1,
				items: { type: ['string', 'number', 'boolean'] },
			},
		})
	})
})
