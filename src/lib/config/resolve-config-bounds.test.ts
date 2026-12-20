/** The policy file's bounds on personal values: the effective value is judged, a refused value leaves no value. */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { CONFIG_KEYS } from './config-keys.constants.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from './__tests__/settings-workspace.types.ts'
import type { ConfigContext, ConfigKeySpec } from './config.types.ts'

/** A personal key that accepts any value, `a` reading the variable `DIALECTE_TEST_A`. */
function personalKeyOf(key: string): ConfigKeySpec {
	return {
		key,
		layer: 'personal',
		environment: key === 'a' ? 'DIALECTE_TEST_A' : undefined,
		description: 'a test key',
		problemOf: () => undefined,
	}
}

const KEYS = ['a', 'b', 'c'].map(personalKeyOf)

/** The context of a call on a workspace, on the host platform, over the test registry unless told otherwise. */
function contextOf(params: {
	workspace: SettingsWorkspace
	environment?: Record<string, string>
	layers?: ConfigContext['layers']
	keys?: readonly ConfigKeySpec[]
}): ConfigContext {
	const { workspace } = params
	return {
		root: workspace.root,
		environment: { ...workspace.environment, ...params.environment },
		platform: HOST_PLATFORM,
		home: workspace.home,
		layers: params.layers,
		keys: params.keys ?? KEYS,
	}
}

/** A policy file whose bounds are the given members, the first on line 4, one line each. */
function policyOf(...bounds: string[]): string {
	return `{\n  "schema": 1,\n  "bounds": {\n    ${bounds.join(',\n    ')}\n  }\n}\n`
}

describe('policy bounds', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{ bound: '{ "max": 4 }', yaml: 'a: 3', value: 3 },
		{ bound: '{ "min": 2 }', yaml: 'a: 3', value: 3 },
		{ bound: '{ "oneOf": ["x", "y"] }', yaml: 'a: x', value: 'x' },
		{ bound: '{ "oneOf": ["x", "y"] }', yaml: 'a: [x, y]', value: ['x', 'y'] },
	])('$bound holds for $yaml → the value is kept', ({ bound, yaml, value }) => {
		const workspace = createSettingsWorkspace({
			personal: `schema: 1\n${yaml}\n`,
			policy: policyOf(`"a": ${bound}`),
		})

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({
			values: resolved.values.map((entry) => entry.value),
			refusals: resolved.refusals,
		}).toEqual({ values: [value], refusals: [] })
	})

	it.each([
		{ bound: '{ "max": 4 }', yaml: 'a: 5', shown: '5', kind: 'max', limit: '4' },
		{ bound: '{ "min": 2 }', yaml: 'a: 1', shown: '1', kind: 'min', limit: '2' },
		{
			bound: '{ "oneOf": ["x", "y"] }',
			yaml: 'a: z',
			shown: '"z"',
			kind: 'oneOf',
			limit: '["x","y"]',
		},
		{
			bound: '{ "oneOf": ["x", "y"] }',
			yaml: 'a: [x, z]',
			shown: '["x","z"]',
			kind: 'oneOf',
			limit: '["x","y"]',
		},
	])('$bound against $yaml → refused on the value line, naming the bound', (row) => {
		const workspace = createSettingsWorkspace({
			personal: `schema: 1\n${row.yaml}\n`,
			policy: policyOf(`"a": ${row.bound}`),
		})
		const policyFile = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [
				{
					file: workspace.personalFile,
					line: 2,
					key: 'a',
					problem: `'a' is ${row.shown}, outside its policy bound ${row.kind} ${row.limit} (${policyFile}:4)`,
				},
			],
			values: [],
		})
	})

	it('a value outside its bound is dropped and a lower source inside the bound does not take over', () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\na: 3\n',
			local: 'schema: 1\na: 5\n',
			policy: policyOf('"a": { "max": 4 }'),
		})
		const policyFile = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ values: resolved.values, refusals: resolved.refusals }).toEqual({
			values: [],
			refusals: [
				{
					file: join(realpathSync.native(workspace.root), '.dialecterc.local'),
					line: 2,
					key: 'a',
					problem: `'a' is 5, outside its policy bound max 4 (${policyFile}:4)`,
				},
			],
		})
	})

	it('only the effective value is judged: an outside file value hidden by an environment value inside the bound is kept', () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\na: z\n',
			policy: policyOf('"a": { "oneOf": ["x", "y"] }'),
		})

		const resolved = resolveConfig(contextOf({ workspace, environment: { DIALECTE_TEST_A: 'x' } }))

		expect({
			values: resolved.values.map((entry) => entry.value),
			refusals: resolved.refusals,
		}).toEqual({ values: ['x'], refusals: [] })
	})

	it('a bound on a project key and on a policy key → a refusal on its line, judging nothing', () => {
		const workspace = createSettingsWorkspace({
			project: 'schema: 1\ngate:\n  fast: [check]\n',
			policy: policyOf('"gate": { "max": 1 }', '"hotFileOwners": { "max": 1 }'),
		})
		const file = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig({ ...contextOf({ workspace }), keys: undefined })

		expect({
			refusals: resolved.refusals,
			kept: resolved.values.map((value) => value.key),
		}).toEqual({
			refusals: [
				{
					file,
					line: 4,
					key: 'gate',
					problem: "'gate' is a project setting: only a personal setting can be bounded",
				},
				{
					file,
					line: 5,
					key: 'hotFileOwners',
					problem: "'hotFileOwners' is a policy setting: only a personal setting can be bounded",
				},
			],
			kept: ['gate'],
		})
	})

	it.each([
		{
			name: 'max on a value that is no number',
			bound: '{ "max": 4 }',
			yaml: 'a: word',
			problem: `'a' is "word", which max 4 cannot judge (it is not a number)`,
		},
		{
			name: 'min above max',
			bound: '{ "min": 5, "max": 3 }',
			yaml: 'a: 4',
			problem: "the bound of 'a' has a min above its max",
		},
		{
			name: 'an empty oneOf',
			bound: '{ "oneOf": [] }',
			yaml: 'a: x',
			problem: "the bound of 'a' has an empty oneOf",
		},
	])('$name → a refusal on the bound line, the value dropped', ({ bound, yaml, problem }) => {
		const workspace = createSettingsWorkspace({
			personal: `schema: 1\n${yaml}\n`,
			policy: policyOf(`"a": ${bound}`),
		})
		const file = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [{ file, line: 4, key: 'a', problem }],
			values: [],
		})
	})

	it.each([
		{ name: 'absent', yaml: 'a: { x: 1 }' },
		{ name: 'through a list', yaml: 'a: [1, 2]' },
		{ name: 'through a scalar', yaml: 'a: 7' },
	])('a bound path reaching no value ($name) → holds', ({ yaml }) => {
		const workspace = createSettingsWorkspace({
			personal: `schema: 1\n${yaml}\n`,
			policy: policyOf('"a.y": { "max": 4 }'),
		})

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ values: resolved.values.length, refusals: resolved.refusals }).toEqual({
			values: 1,
			refusals: [],
		})
	})

	it('a nested path is judged on the nested value', () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\na:\n  y: 9\n',
			policy: policyOf('"a.y": { "max": 4 }'),
		})
		const policyFile = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig(contextOf({ workspace }))

		expect(resolved.refusals).toEqual([
			{
				file: workspace.personalFile,
				line: 2,
				key: 'a.y',
				problem: `'a.y' is 9, outside its policy bound max 4 (${policyFile}:4)`,
			},
		])
	})

	it('a bound on an unknown key → a finding only', () => {
		const workspace = createSettingsWorkspace({ policy: policyOf('"zzz": { "max": 1 }') })

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ refusals: resolved.refusals, findings: resolved.findings }).toEqual({
			refusals: [],
			findings: [
				{
					file: realpathSync.native(workspace.policyFile),
					line: 4,
					key: 'zzz',
					problem: "'zzz' is not a personal setting (unknown key)",
				},
			],
		})
	})

	it('an environment value outside its bound → refused at env <variable>:0', () => {
		const workspace = createSettingsWorkspace({ policy: policyOf('"a": { "oneOf": ["x", "y"] }') })
		const policyFile = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig(contextOf({ workspace, environment: { DIALECTE_TEST_A: 'z' } }))

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [
				{
					file: 'env DIALECTE_TEST_A',
					line: 0,
					key: 'a',
					problem: `'a' is "z", outside its policy bound oneOf ["x","y"] (${policyFile}:4)`,
				},
			],
			values: [],
		})
	})

	it("layers ['personal'] over the real registry narrowed to load → load.budget is judged, the bound of editor is skipped", () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\nload:\n  budget: 9\n',
			policy: policyOf('"load.budget": { "max": 4 }', '"editor": { "oneOf": ["vim"] }'),
		})
		const policyFile = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig({
			...contextOf({ workspace, layers: ['personal'] }),
			keys: CONFIG_KEYS.filter((spec) => spec.key === 'load'),
		})

		expect({ refusals: resolved.refusals, findings: resolved.findings.length }).toEqual({
			refusals: [
				{
					file: workspace.personalFile,
					line: 2,
					key: 'load.budget',
					problem: `'load.budget' is 9, outside its policy bound max 4 (${policyFile}:4)`,
				},
			],
			findings: 1,
		})
	})

	it("a policy file with a file-level refusal, layers ['personal'] → the refusal and no personal value (fail closed)", () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\na: 3\n',
			policy: '{\n  "schema": 2\n}\n',
		})

		const resolved = resolveConfig(
			contextOf({
				workspace,
				layers: ['personal'],
				keys: KEYS.filter((spec) => spec.key === 'a'),
			}),
		)

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [
				{
					file: realpathSync.native(workspace.policyFile),
					line: 2,
					key: 'schema',
					problem: 'schema 2 is not the version this cli reads (1): upgrade the cli',
				},
			],
			values: [],
		})
	})
})
