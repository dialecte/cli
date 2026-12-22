/** A second `repos:` entry for one repository: its finding names the entry's line, never the repository. */
import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { createConfigWorkspace } from '../../../test/config-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

import type { ConfigWorkspace } from '../../../test/config-workspace.types.ts'
import type { ConfigContext } from './config.types.ts'

/** The context of a call on a workspace, on the host platform. */
function contextOf(workspace: ConfigWorkspace): ConfigContext {
	return {
		root: workspace.root,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	}
}

describe(
	'resolveConfig, repos: entries naming one repository',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a second spelling of one repository → a finding on its line without the repository', () => {
			const workspace = createConfigWorkspace({
				personal:
					'schema: 1\nrepos:\n  github.com/qzrepo123/x:\n    editor: code\n  https://github.com/qzrepo123/x.git:\n    editor: vim\n',
			})

			const { findings } = resolveConfig(contextOf(workspace))

			expect({ findings, text: JSON.stringify(findings).includes('qzrepo123') }).toEqual({
				findings: [
					{
						file: workspace.personalFile,
						line: 5,
						key: 'repos',
						problem:
							'this repos entry names the same repository as an earlier entry: only the first is used',
					},
				],
				text: false,
			})
		})
	},
)
