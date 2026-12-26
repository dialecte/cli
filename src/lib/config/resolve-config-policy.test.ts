/** The policy layer of `resolveConfig`: the settings of the policy file, their source, their refusals. */
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'

import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { stableJson } from '../../factory/stable-json.ts'
import { addLinkedWorktree, createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { CONFIG_KEYS } from './config-keys.constants.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from './__tests__/settings-workspace.types.ts'
import type { ConfigContext, ConfigKeySpec } from './config.types.ts'

/** The context of a call from `root` on a workspace, on the host platform. */
function contextOf(params: { workspace: SettingsWorkspace; root?: string }): ConfigContext {
	const { workspace } = params
	return {
		root: params.root ?? workspace.root,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	}
}

const KEYS: readonly ConfigKeySpec[] = [
	{
		key: 'p',
		layer: 'project',
		description: 'a project setting of the test',
		problemOf: () => undefined,
	},
	{
		key: 'a',
		layer: 'personal',
		description: 'a personal setting of the test',
		problemOf: () => undefined,
	},
]

const OWNERS = { 'a/**': { owner: 'x' } }
const POLICY = `{
  "schema": 1,
  "settings": {
    "hotFileOwners": { "a/**": { "owner": "x" } }
  }
}
`

describe('the policy layer', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('no policy file → no policy identity, no value, no finding', () => {
		const workspace = createSettingsWorkspace()

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({
			policy: resolved.policy,
			values: resolved.values,
			findings: resolved.findings,
		}).toEqual({ policy: undefined, values: [], findings: [] })
	})

	it('a policy key in settings → its value, a policy source with its line, the file identity', () => {
		const workspace = createSettingsWorkspace({ policy: POLICY })
		const file = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ values: resolved.values, policy: resolved.policy }).toEqual({
			values: [{ key: 'hotFileOwners', value: OWNERS, source: { kind: 'policy', file, line: 4 } }],
			policy: {
				file,
				digest: createHash('sha256')
					.update(stableJson(JSON.parse(POLICY)))
					.digest('hex'),
			},
		})
	})

	it('a project key and a personal key in settings → refused naming their home, no value', () => {
		const workspace = createSettingsWorkspace({
			policy: '{\n  "schema": 1,\n  "settings": {\n    "gate": {},\n    "editor": "zed"\n  }\n}\n',
		})
		const file = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [
				{
					file,
					line: 4,
					key: 'gate',
					problem: "'gate' is a project setting: it belongs in .dialecterc, not in the policy file",
				},
				{
					file,
					line: 5,
					key: 'editor',
					problem:
						"'editor' is a personal setting: it belongs in the personal config.yml, not in the policy file",
				},
			],
			values: [],
		})
	})

	it('an unknown key in settings → a finding only, not a refusal', () => {
		const workspace = createSettingsWorkspace({
			policy: '{\n  "schema": 1,\n  "settings": {\n    "zzz": 1\n  }\n}\n',
		})

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({
			refusals: resolved.refusals,
			findings: resolved.findings,
			values: resolved.values,
		}).toEqual({
			refusals: [],
			findings: [
				{
					file: realpathSync.native(workspace.policyFile),
					line: 4,
					key: 'zzz',
					problem: "'zzz' is not a policy setting (unknown key)",
				},
			],
			values: [],
		})
	})

	it('a value failing its check → refused on its line, absent from the values', () => {
		const workspace = createSettingsWorkspace({
			policy: '{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": "x"\n  }\n}\n',
		})

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [
				{
					file: realpathSync.native(workspace.policyFile),
					line: 4,
					key: 'hotFileOwners',
					problem: "'hotFileOwners' must be a mapping of globs to owners",
				},
			],
			values: [],
		})
	})

	it('a file-level finding → the refusal, no policy identity, no value from the file', () => {
		const workspace = createSettingsWorkspace({ policy: '{\n  "schema": 2\n}\n' })

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({
			files: resolved.refusals.map((finding) => finding.file),
			policy: resolved.policy,
			values: resolved.values,
		}).toEqual({
			files: [realpathSync.native(workspace.policyFile)],
			policy: undefined,
			values: [],
		})
	})

	it('keys narrowed to hotFileOwners → its value is judged, a misplaced gate entry is neither a finding nor a refusal', () => {
		const workspace = createSettingsWorkspace({
			policy:
				'{\n  "schema": 1,\n  "settings": {\n    "gate": {},\n    "hotFileOwners": { "a/**": { "owner": "x" } }\n  }\n}\n',
		})
		const keys = CONFIG_KEYS.filter((spec) => spec.key === 'hotFileOwners')

		const resolved = resolveConfig({ ...contextOf({ workspace }), keys })

		expect({
			values: resolved.values,
			refusals: resolved.refusals,
			findings: resolved.findings,
		}).toEqual({
			values: [
				{
					key: 'hotFileOwners',
					value: OWNERS,
					source: { kind: 'policy', file: realpathSync.native(workspace.policyFile), line: 5 },
				},
			],
			refusals: [],
			findings: [],
		})
	})

	it('a bound path written twice → the refusal on the policy file, personal values dropped, project value kept', () => {
		const workspace = createSettingsWorkspace({
			project: 'schema: 1\np: 1\n',
			personal: 'schema: 1\na: 3\n',
			policy:
				'{\n  "schema": 1,\n  "bounds": {\n    "a": { "max": 4 },\n    "a": { "max": 9 }\n  }\n}\n',
		})

		const resolved = resolveConfig({ ...contextOf({ workspace }), keys: KEYS })

		expect({
			refusals: resolved.refusals,
			policy: resolved.policy,
			values: resolved.values.map((value) => [value.key, value.value, value.source.kind]),
		}).toEqual({
			refusals: [
				{
					file: realpathSync.native(workspace.policyFile),
					line: 5,
					key: 'a',
					problem: "'a' is written more than once in one object: write it once",
				},
			],
			policy: undefined,
			values: [['p', 1, 'project']],
		})
	})

	it('a policy file refused for its schema → the project layer is kept, personal values dropped', () => {
		const workspace = createSettingsWorkspace({
			project: 'schema: 1\np: 1\n',
			personal: 'schema: 1\na: 3\n',
			policy: '{\n  "schema": 2\n}\n',
		})

		const resolved = resolveConfig({ ...contextOf({ workspace }), keys: KEYS })

		expect({
			refusals: resolved.refusals,
			values: resolved.values.map((value) => [value.key, value.value, value.source.kind]),
		}).toEqual({
			refusals: [
				{
					file: realpathSync.native(workspace.policyFile),
					line: 2,
					key: 'schema',
					problem: 'schema 2 is not the version this cli reads (1): upgrade the cli',
				},
			],
			values: [['p', 1, 'project']],
		})
	})

	it('a linked worktree reads the same policy file', () => {
		const workspace = createSettingsWorkspace({ policy: POLICY })
		const linked = addLinkedWorktree(workspace)

		const resolved = resolveConfig(contextOf({ workspace, root: linked }))

		expect(resolved.values.map((value) => value.source)).toEqual([
			{ kind: 'policy', file: realpathSync.native(workspace.policyFile), line: 4 },
		])
	})

	it('a key the registry refuses, in settings and in a bound → the registry refusal only, no unknown-key finding', () => {
		const workspace = createSettingsWorkspace({
			policy:
				'{\n  "schema": 1,\n  "settings": {\n    "a": 1\n  },\n  "bounds": {\n    "a": { "max": 4 }\n  }\n}\n',
		})
		const keys = [{ ...KEYS[1], sources: [] }]

		const resolved = resolveConfig({ ...contextOf({ workspace }), keys })

		expect(resolved.findings).toEqual([
			{ file: 'the key registry', line: 0, key: 'a', problem: "'a' sources is empty" },
		])
	})

	it('a pack key refused for its name or its rule, bounded → the pack refusals only, no unknown-key finding', () => {
		const workspace = createSettingsWorkspace({
			policy: '{\n  "schema": 1,\n  "bounds": {\n    "bad": { "max": 4 }\n  }\n}\n',
		})
		const bad: ConfigKeySpec = { ...KEYS[0], key: 'bad', environment: 'VAR' }

		const resolved = resolveConfig({
			...contextOf({ workspace }),
			keys: KEYS,
			packs: [{ name: 'first', keys: [KEYS[1], bad] }],
		})

		expect(resolved.findings).toEqual([
			{
				file: 'pack first',
				line: 0,
				key: 'a',
				problem: "'a' is already a registry key: a pack cannot redefine it",
			},
			{
				file: 'pack first',
				line: 0,
				key: 'bad',
				problem:
					"'bad' names the variable VAR but is a project setting: only a personal setting reads the environment",
			},
		])
	})
})
