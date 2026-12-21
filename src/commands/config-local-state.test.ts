/** `config check` and `corpus list` over a local file git tracks: the refusal reaches the command, exit 1 and 2. */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import { HOST_PLATFORM } from '../../test/config-workspace.constants.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { TRACKED_TEXT } from '../lib/config/__tests__/local-file-state-texts.ts'
import { createSettingsWorkspace } from '../lib/config/__tests__/settings-workspace.ts'
import { trackLocalFile } from '../lib/config/__tests__/tracked-local-file.ts'
import { runConfig } from './config.ts'
import { runCorpus } from './corpus.ts'

import { describe, expect, it } from 'vitest'

const MARKER = 'qzmarker7'

describe('a tracked local file at the commands', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('R7 config check -> a ✗ line naming the file on line 0 with the tracked text, exit 1, the marker nowhere', () => {
		const workspace = createSettingsWorkspace({ local: `schema: 1\neditor: ${MARKER}\n` })
		trackLocalFile(workspace)
		const file = join(realpathSync.native(workspace.root), '.dialecterc.local')

		const result = runConfig({
			cwd: workspace.root,
			argv: ['check'],
			environment: workspace.environment,
			platform: HOST_PLATFORM,
			home: workspace.home,
		})

		expect({ exitCode: result.exitCode, lines: result.output.split('\n') }).toEqual({
			exitCode: 1,
			lines: expect.arrayContaining([`✗ ${file}:0: ${TRACKED_TEXT}`]),
		})
		expect(result.output).not.toContain(MARKER)
	})

	it('R8 corpus list over a tracked local file -> exit 2, the refusal names the local file', async () => {
		const workspace = createSettingsWorkspace({ local: 'schema: 1\neditor: zed\n' })
		trackLocalFile(workspace)
		const file = join(realpathSync.native(workspace.root), '.dialecterc.local')

		const result = await runCorpus({
			cwd: workspace.root,
			argv: ['list'],
			environment: {
				...workspace.environment,
				DIALECTE_CORPORA_DIR: join(temporaryFolder('dialecte-corpora-'), 'cache'),
				HOME: workspace.home,
			},
			platform: HOST_PLATFORM,
			home: workspace.home,
			shipped: {
				manifest: { sources: [] },
				overrides: temporaryFolder('dialecte-corpus-overrides-'),
			},
		})

		expect({ exitCode: result.exitCode, output: result.output }).toEqual({
			exitCode: 2,
			output: `${file}:0: ${TRACKED_TEXT}`,
		})
	})
})
