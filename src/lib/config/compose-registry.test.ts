import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
/** The pack seam: the registry a resolution reads is the base then the keys the packs add. */
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { composeRegistry } from './compose-registry.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

import type { ConfigKeySpec } from './config.types.ts'

/** A key of `layer` accepting any value, optionally naming a variable. */
function keyOf(params: {
	key: string
	layer?: ConfigKeySpec['layer']
	environment?: string
}): ConfigKeySpec {
	return {
		key: params.key,
		layer: params.layer ?? 'personal',
		environment: params.environment,
		description: 'a test key',
		problemOf: () => undefined,
	}
}

describe('composeRegistry', () => {
	it('pack keys follow the base, in pack order, with no conflict', () => {
		const [a, b, c] = ['a', 'b', 'c'].map((key) => keyOf({ key }))

		expect(
			composeRegistry({
				base: [a],
				packs: [
					{ name: 'first', keys: [b] },
					{ name: 'second', keys: [c] },
				],
			}),
		).toEqual({ keys: [a, b, c], conflicts: [] })
	})

	it('a pack key reusing a base or earlier pack key → a refusal at pack <name>:0, the first key kept', () => {
		const base = keyOf({ key: 'a' })
		const earlier = keyOf({ key: 'b' })

		expect(
			composeRegistry({
				base: [base],
				packs: [
					{ name: 'first', keys: [keyOf({ key: 'a' }), earlier] },
					{ name: 'second', keys: [keyOf({ key: 'b' })] },
				],
			}),
		).toEqual({
			keys: [base, earlier],
			conflicts: [
				{
					file: 'pack first',
					line: 0,
					key: 'a',
					problem: "'a' is already a registry key: a pack cannot redefine it",
				},
				{
					file: 'pack second',
					line: 0,
					key: 'b',
					problem: "'b' is already a registry key: a pack cannot redefine it",
				},
			],
		})
	})

	it('a pack key breaking the registry rule → a refusal at pack <name>:0, no key', () => {
		expect(
			composeRegistry({
				base: [],
				packs: [
					{ name: 'first', keys: [keyOf({ key: 'bad', layer: 'project', environment: 'VAR' })] },
				],
			}),
		).toEqual({
			keys: [],
			conflicts: [
				{
					file: 'pack first',
					line: 0,
					key: 'bad',
					problem:
						"'bad' names the variable VAR but is a project setting: only a personal setting reads the environment",
				},
			],
		})
	})
})

describe('resolveConfig with packs', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a pack key resolves from its source, after the base keys', () => {
		const workspace = createSettingsWorkspace({ personal: 'schema: 1\nb: 4\n' })

		const resolved = resolveConfig({
			root: workspace.root,
			environment: workspace.environment,
			platform: HOST_PLATFORM,
			home: workspace.home,
			keys: [keyOf({ key: 'a' })],
			packs: [{ name: 'first', keys: [keyOf({ key: 'b' })] }],
		})

		expect(resolved.values.map((value) => [value.key, value.value])).toEqual([['b', 4]])
	})

	it('with both keys and packs the base is context.keys, not the shipped registry', () => {
		const workspace = createSettingsWorkspace({ personal: 'schema: 1\neditor: zed\nb: 4\n' })

		const resolved = resolveConfig({
			root: workspace.root,
			environment: workspace.environment,
			platform: HOST_PLATFORM,
			home: workspace.home,
			keys: [keyOf({ key: 'a' })],
			packs: [{ name: 'first', keys: [keyOf({ key: 'b' })] }],
		})

		expect(resolved.values.map((value) => value.key)).toEqual(['b'])
	})

	it('a conflicting or rule-breaking pack key → a refusal naming the pack, no value for it', () => {
		const workspace = createSettingsWorkspace({ personal: 'schema: 1\na: 1\nbad: 2\n' })

		const resolved = resolveConfig({
			root: workspace.root,
			environment: workspace.environment,
			platform: HOST_PLATFORM,
			home: workspace.home,
			keys: [keyOf({ key: 'a' })],
			packs: [
				{
					name: 'first',
					keys: [keyOf({ key: 'a' }), keyOf({ key: 'bad', layer: 'project', environment: 'VAR' })],
				},
			],
		})

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [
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
			],
			values: [
				{
					key: 'a',
					value: 1,
					source: { kind: 'personal', file: expect.any(String), line: 2 },
				},
			],
		})
	})
})
