/** A policy key found in `.dialecterc` or `config.yml` is refused naming the policy file. */
import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { createConfigWorkspace } from '../../../test/config-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

import type { ConfigWorkspace } from '../../../test/config-workspace.types.ts'
import type { ConfigContext, ConfigKeySpec } from './config.types.ts'

/** The context of a call on a workspace, on the host platform. */
function contextOf(workspace: ConfigWorkspace): ConfigContext {
	return {
		root: workspace.root,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	}
}

/** A policy key of a test registry. */
function policyKey(key: string): ConfigKeySpec {
	return { key, layer: 'policy', description: 'a setting of the test', problemOf: () => undefined }
}

describe('a policy key in the wrong file', { timeout: STORE_CASE_TIMEOUT }, () => {
	const keys = [policyKey('owners')]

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
