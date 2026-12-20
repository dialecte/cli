/** `config list` prints a value of the policy file with its place. */
import { realpathSync } from 'node:fs'

import { HOST_PLATFORM } from '../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createSettingsWorkspace } from '../lib/config/__tests__/settings-workspace.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from '../lib/config/__tests__/settings-workspace.types.ts'
import type { RunConfigParams } from './config.types.ts'

/** What `runConfig` is called with on `workspace`, on the host platform. */
function callOf(params: { workspace: SettingsWorkspace; argv: string[] }): RunConfigParams {
	const { workspace } = params
	return {
		cwd: workspace.root,
		argv: params.argv,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	}
}

describe('config list: the policy source', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a policy value → its file:line in the text, its source object in --json', () => {
		const workspace = createSettingsWorkspace({
			policy:
				'{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": { "a/**": { "owner": "x" } }\n  }\n}\n',
		})
		const file = realpathSync.native(workspace.policyFile)

		const text = runConfig(callOf({ workspace, argv: ['list'] }))
		const json = runConfig(callOf({ workspace, argv: ['list', '--json'] }))

		expect({
			lines: text.output.split('\n'),
			values: (JSON.parse(json.output) as { values: unknown[] }).values,
		}).toEqual({
			lines: [`hotFileOwners  {"a/**":{"owner":"x"}}  ${file}:4`],
			values: [
				{
					key: 'hotFileOwners',
					value: { 'a/**': { owner: 'x' } },
					source: { kind: 'policy', file, line: 4 },
				},
			],
		})
	})
})
