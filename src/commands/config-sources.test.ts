/** `config list` prints each source kind with its place; `--json` carries it as an object. */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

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

describe('config list sources', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a value of .dialecterc.local → its file:line in the text, its source object in --json', () => {
		const workspace = createSettingsWorkspace({ local: 'schema: 1\neditor: vim\n' })
		const file = join(realpathSync.native(workspace.root), '.dialecterc.local')

		const text = runConfig(callOf({ workspace, argv: ['list'] }))
		const json = runConfig(callOf({ workspace, argv: ['list', '--json'] }))

		expect({
			lines: text.output.split('\n'),
			values: (JSON.parse(json.output) as { values: unknown[] }).values,
		}).toEqual({
			lines: [`editor  "vim"  ${file}:2`],
			values: [{ key: 'editor', value: 'vim', source: { kind: 'local', file, line: 2 } }],
		})
	})
})
