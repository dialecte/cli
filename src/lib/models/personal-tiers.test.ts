/** The release's tier map with the personal key `models` over it, read from the person's settings files. */
import { findingOf, refusalFindingsOf } from '../../../test/config-workspace-refusal.ts'
import { HOST_PLATFORM, WORKSPACE_REPO_KEY } from '../../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { createSettingsWorkspace } from '../config/__tests__/settings-workspace.ts'
import { MODEL_TIERS } from './model-tiers.constants.ts'
import { personalTiersOf } from './personal-tiers.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from '../config/__tests__/settings-workspace.types.ts'
import type { ConfigContext } from '../config/config.types.ts'
import type { ModelTierMap, ModelTierName, TierModel, VendorId } from './model-tiers.types.ts'

/** The context of a call on a workspace, on the host platform. */
function contextOf(workspace: SettingsWorkspace): ConfigContext {
	return {
		root: workspace.root,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	}
}

/** The release's map as shipped, copied before any call. */
const RELEASE = structuredClone(MODEL_TIERS)

/** The release's map with one tier's row replaced by `row`. */
function releaseWith(params: {
	vendor: VendorId
	tier: ModelTierName
	row: TierModel
}): ModelTierMap {
	const { vendor, tier, row } = params
	const release = RELEASE.vendors[vendor]
	return {
		vendors: {
			...RELEASE.vendors,
			[vendor]: { ...release, tiers: { ...release.tiers, [tier]: row } },
		},
	}
}

/** The map read, or what the reading threw, so that a throw fails the assertion. */
function tiersOrThrownOf(context: ConfigContext): unknown {
	try {
		return personalTiersOf(context)
	} catch (error) {
		return error
	}
}

/** A `models` key naming one tier's model, indented by `indent`. */
function modelsOf(params: {
	vendor: VendorId
	tier: ModelTierName
	model: string
	indent?: string
}): string {
	const { vendor, tier, model, indent = '' } = params
	return `${indent}models:\n${indent}  ${vendor}:\n${indent}    ${tier}:\n${indent}      model: ${model}\n`
}

const NOVA = modelsOf({ vendor: 'openai', tier: 'strong', model: 'Nova' })
const FABLE = modelsOf({ vendor: 'anthropic', tier: 'strong', model: 'Fable 5.2' })
const ONLY_FABLE = releaseWith({
	vendor: 'anthropic',
	tier: 'strong',
	row: { model: 'Fable 5.2' },
})

/** The settings files of a case and the map they give. */
const MAP_ROWS: { name: string; personal: string; local?: string; expected: ModelTierMap }[] = [
	{ name: 'no key: the release table', personal: 'schema: 1\neditor: zed\n', expected: RELEASE },
	{
		name: 'one tier named: replaced whole, its default effort gone',
		personal: `schema: 1\n${NOVA}`,
		expected: releaseWith({ vendor: 'openai', tier: 'strong', row: { model: 'Nova' } }),
	},
	{
		name: '.dialecterc.local replaces the key of config.yml',
		personal: `schema: 1\n${NOVA}`,
		local: `schema: 1\n${FABLE}`,
		expected: ONLY_FABLE,
	},
	{
		name: 'the repos entry of this repository replaces the top-level key',
		personal: `schema: 1\n${NOVA}repos:\n  ${WORKSPACE_REPO_KEY}:\n${modelsOf({
			vendor: 'anthropic',
			tier: 'strong',
			model: 'Fable 5.2',
			indent: '    ',
		})}`,
		expected: ONLY_FABLE,
	},
]

describe('personalTiersOf', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(MAP_ROWS)('$name, MODEL_TIERS untouched', ({ personal, local, expected }) => {
		const workspace = createSettingsWorkspace({ personal, local })

		const tiers = tiersOrThrownOf(contextOf(workspace))

		expect([tiers, MODEL_TIERS]).toStrictEqual([expected, RELEASE])
	})

	it('a refused file -> a ConfigRefusal with the finding text', () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\nmodels:\n  anthropic:\n    strong:\n      effort: high\n',
		})

		expect(refusalFindingsOf(() => personalTiersOf(contextOf(workspace)))).toEqual([
			findingOf({ file: workspace.personalFile, line: 2, key: 'models', problem: /model/ }),
		])
	})

	it('a value outside its policy bound -> a ConfigRefusal with the finding text', () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\nmodels:\n  anthropic:\n    strong:\n      model: Fable 5.2\n',
			policy:
				'{ "schema": 1, "bounds": { "models.anthropic.strong.model": { "oneOf": ["Opus 5.6"] } } }\n',
		})

		expect(refusalFindingsOf(() => personalTiersOf(contextOf(workspace)))).toEqual([
			findingOf({
				file: workspace.personalFile,
				line: 2,
				key: 'models.anthropic.strong.model',
				problem: /Opus 5\.6/,
			}),
		])
	})
})
