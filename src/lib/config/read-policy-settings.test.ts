/** The policy reader: the policy keys' values, the refusals thrown as `ConfigRefusal`. */
import { realpathSync } from 'node:fs'

import { refusalFindingsOf } from '../../../test/config-workspace-refusal.ts'
import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { readPolicySettings } from './read-policy-settings.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from './__tests__/settings-workspace.types.ts'
import type { ConfigContext } from './config.types.ts'

/** The context of a call on a workspace, on the host platform. */
function contextOf(workspace: SettingsWorkspace): ConfigContext {
	return {
		root: workspace.root,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	}
}

describe('readPolicySettings', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a policy file → exactly its policy values', () => {
		const workspace = createSettingsWorkspace({
			policy:
				'{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": { "a/**": { "owner": "x" } }\n  }\n}\n',
		})

		expect(readPolicySettings(contextOf(workspace))).toEqual({
			hotFileOwners: { 'a/**': { owner: 'x' } },
		})
	})

	it('no policy file → an empty object', () => {
		expect(readPolicySettings(contextOf(createSettingsWorkspace()))).toEqual({})
	})

	it('a refused value → throws ConfigRefusal holding the finding', () => {
		const workspace = createSettingsWorkspace({
			policy: '{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": "x"\n  }\n}\n',
		})

		expect(refusalFindingsOf(() => readPolicySettings(contextOf(workspace)))).toEqual([
			{
				file: realpathSync.native(workspace.policyFile),
				line: 4,
				key: 'hotFileOwners',
				problem: "'hotFileOwners' must be a mapping of globs to owners",
			},
		])
	})
})
