/** A policy refusal names the key: neither a refused `schema` nor the bound of a private list is printed. */
import { realpathSync } from 'node:fs'

import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { CONFIG_KEYS } from './config-keys.constants.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

describe('a refused policy value', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{
			name: 'V4: a schema that is no number → named by the key only',
			policy: '{ "schema": "FAKE-VALUE" }\n',
			problem: 'schema is no version number: this cli reads 1',
		},
		{
			name: 'V5: a private list outside a oneOf bound → the limit masked',
			policy: '{ "schema": 1, "bounds": { "forbiddenWords": { "oneOf": ["FAKE-LIMIT"] } } }\n',
			problem: "'forbiddenWords' is outside its policy bound oneOf (private) (<policy file>:1)",
		},
		{
			name: 'V6: a private list under a max bound → unjudgeable, the limit masked',
			policy: '{ "schema": 1, "bounds": { "forbiddenWords": { "max": 7 } } }\n',
			problem: "'forbiddenWords' cannot be judged by max (private) (it is not a number)",
		},
	])('$name', ({ policy, problem }) => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\nforbiddenWords: [FAKE-WORD]\n',
			policy,
		})
		const policyFile = realpathSync.native(workspace.policyFile)

		const resolved = resolveConfig({
			root: workspace.root,
			environment: workspace.environment,
			platform: HOST_PLATFORM,
			home: workspace.home,
			layers: undefined,
			keys: CONFIG_KEYS,
		})

		expect(
			resolved.refusals.map((refusal) => refusal.problem.replace(policyFile, '<policy file>')),
		).toEqual([problem])
	})
})
