/** Flags: the highest source of a personal key, judged by the key's check, its sources and the policy bounds. */
import { realpathSync } from 'node:fs'

import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { CONFIG_KEYS } from './config-keys.constants.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from './__tests__/settings-workspace.types.ts'
import type { ConfigClass, ConfigContext, ConfigFlagValue, ConfigKeySpec } from './config.types.ts'

/** A personal key reading `DIALECTE_TEST_A` for `a`; `n` accepts numbers only, the others anything. */
function personalKeyOf(key: string): ConfigKeySpec {
	return {
		key,
		layer: 'personal',
		environment: key === 'a' ? 'DIALECTE_TEST_A' : undefined,
		description: 'a test key',
		problemOf: (value) =>
			key === 'n' && typeof value !== 'number' ? 'must be a number' : undefined,
	}
}

const KEYS = ['a', 'n'].map(personalKeyOf)

/** The context of a call on a workspace, on the host platform, with the flags given. */
function contextOf(params: {
	workspace: SettingsWorkspace
	flags: readonly ConfigFlagValue[]
	keys?: readonly ConfigKeySpec[]
	environment?: Record<string, string>
	layers?: readonly ConfigClass[]
}): ConfigContext {
	const { workspace } = params
	return {
		root: workspace.root,
		environment: { ...workspace.environment, ...params.environment },
		platform: HOST_PLATFORM,
		home: workspace.home,
		keys: params.keys,
		flags: params.flags,
		layers: params.layers,
	}
}

describe('flags', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a flag value beats every file and the environment, its source names the flag', () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\na: personal\n',
			local: 'schema: 1\na: local\n',
		})

		const resolved = resolveConfig(
			contextOf({
				workspace,
				keys: KEYS,
				environment: { DIALECTE_TEST_A: 'env' },
				flags: [{ key: 'a', value: 'flag', flag: '--a' }],
			}),
		)

		expect(resolved.values).toEqual([
			{ key: 'a', value: 'flag', source: { kind: 'flag', flag: '--a' } },
		])
	})

	it.each([
		{
			key: 'gate',
			value: { fast: ['check'] },
			problem: "'gate' cannot be set by a flag: flags set personal settings only",
		},
		{
			key: 'hotFileOwners',
			value: {},
			problem: "'hotFileOwners' cannot be set by a flag: flags set personal settings only",
		},
		{ key: 'corpora', value: {}, problem: "'corpora' cannot be set by a flag" },
	])('a flag for $key → refused at <flag>:0, no value', ({ key, value, problem }) => {
		const workspace = createSettingsWorkspace()

		const resolved = resolveConfig(
			contextOf({ workspace, flags: [{ key, value, flag: `--${key}` }] }),
		)

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [{ file: `--${key}`, line: 0, key, problem }],
			values: [],
		})
	})

	it('a flag value outside its policy bound → refused naming the bound, no value (a lower source does not take over)', () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\na: x\n',
			policy: '{\n  "schema": 1,\n  "bounds": {\n    "a": { "oneOf": ["x", "y"] }\n  }\n}\n',
		})
		const policyFile = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig(
			contextOf({ workspace, keys: KEYS, flags: [{ key: 'a', value: 'z', flag: '--a' }] }),
		)

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [
				{
					file: '--a',
					line: 0,
					key: 'a',
					problem: `'a' is "z", outside its policy bound oneOf ["x","y"] (${policyFile}:4)`,
				},
			],
			values: [],
		})
	})

	it("a flag value failing the key's check → refused at <flag>:0, the next source wins", () => {
		const workspace = createSettingsWorkspace({ personal: 'schema: 1\nn: 3\n' })

		const resolved = resolveConfig(
			contextOf({ workspace, keys: KEYS, flags: [{ key: 'n', value: 'x', flag: '--n' }] }),
		)

		expect({
			refusals: resolved.refusals,
			values: resolved.values.map((value) => value.value),
		}).toEqual({
			refusals: [{ file: '--n', line: 0, key: 'n', problem: "'n' must be a number" }],
			values: [3],
		})
	})

	it.each([
		{
			name: 'a name no registry holds',
			flag: { key: 'zz', value: 1, flag: '--zz' },
			keys: KEYS,
			layers: undefined,
			refusals: [
				{
					file: '--zz',
					line: 0,
					key: 'zz',
					problem: "'zz' cannot be set by a flag: no setting has this name",
				},
			],
		},
		{
			name: 'a known key the keys filter leaves out',
			flag: { key: 'editor', value: 'zed', flag: '--editor' },
			keys: CONFIG_KEYS.filter((spec) => spec.key === 'host'),
			layers: undefined,
			refusals: [
				{
					file: '--editor',
					line: 0,
					key: 'editor',
					problem: "'editor' cannot be set by a flag here: the command does not read this setting",
				},
			],
		},
		{
			name: 'a key of a call that does not resolve the personal layer',
			flag: { key: 'a', value: 1, flag: '--a' },
			keys: KEYS,
			layers: ['project'] as const,
			refusals: [
				{
					file: '--a',
					line: 0,
					key: 'a',
					problem: "'a' cannot be set by a flag here: the command does not read this setting",
				},
			],
		},
		{
			name: 'a key the registry refuses and whose sources leave out the flag',
			flag: { key: 'a', value: 1, flag: '--a' },
			keys: [{ ...personalKeyOf('a'), sources: [] }],
			layers: undefined,
			refusals: [
				{ file: 'the key registry', line: 0, key: 'a', problem: "'a' sources is empty" },
				{ file: '--a', line: 0, key: 'a', problem: "'a' cannot be set by a flag" },
			],
		},
		{
			name: 'a key the registry refuses whose sources allow the flag',
			flag: { key: 'a', value: 1, flag: '--a' },
			keys: [{ ...personalKeyOf('a'), sources: ['personal', 'flag', 'project'] as const }],
			layers: undefined,
			refusals: [
				{
					file: 'the key registry',
					line: 0,
					key: 'a',
					problem:
						"'a' sources project leave its class personal (personal, repo, local, environment, flag)",
				},
				{
					file: '--a',
					line: 0,
					key: 'a',
					problem: "'a' cannot be set by a flag here: the command does not read this setting",
				},
			],
		},
	])('a flag for $name → refused at <flag>:0, no value', ({ flag, keys, layers, refusals }) => {
		const workspace = createSettingsWorkspace()

		const resolved = resolveConfig(contextOf({ workspace, keys, layers, flags: [flag] }))

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals,
			values: [],
		})
	})
})
