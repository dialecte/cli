/** A local file git tracks, does not ignore or cannot judge is refused whole: no value, one finding, the lower layers stand. */
import { realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { commonGitFolderOf } from '../git.ts'
import { EXPOSED_TEXT, TRACKED_TEXT } from './__tests__/local-file-state-texts.ts'
import { addLinkedWorktree, createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { trackLocalFile } from './__tests__/tracked-local-file.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from './__tests__/settings-workspace.types.ts'

const MARKER = 'qzmarker7'

function resolveFrom(params: { workspace: SettingsWorkspace; root?: string }) {
	const { workspace } = params
	return resolveConfig({
		root: params.root ?? workspace.root,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	})
}

/** The local file as the reader names it: the real path (git reports the common folder resolved). */
function localFileOf(workspace: SettingsWorkspace): string {
	return join(realpathSync.native(workspace.root), '.dialecterc.local')
}

describe('.dialecterc.local judged by git', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('R1 a tracked local file holding a value -> no local value, one finding on line 0, the marker nowhere', () => {
		const workspace = createSettingsWorkspace({ local: `schema: 1\neditor: ${MARKER}\n` })
		trackLocalFile(workspace)

		const resolved = resolveFrom({ workspace })

		expect({ values: resolved.values, refusals: resolved.refusals }).toEqual({
			values: [],
			refusals: [{ file: localFileOf(workspace), line: 0, problem: TRACKED_TEXT }],
		})
		expect(JSON.stringify(resolved.refusals)).not.toContain(MARKER)
	})

	it('R2 an untracked, not ignored local file -> one finding naming the ignore line, no value', () => {
		const workspace = createSettingsWorkspace({ ignored: false, local: 'schema: 1\neditor: zed\n' })

		const resolved = resolveFrom({ workspace })

		expect({ values: resolved.values, refusals: resolved.refusals }).toEqual({
			values: [],
			refusals: [{ file: localFileOf(workspace), line: 0, problem: EXPOSED_TEXT }],
		})
	})

	it('R3 a tracked local file and the same key in the personal config.yml -> the personal value is the effective one', () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\neditor: vim\n',
			local: 'schema: 1\neditor: zed\n',
		})
		trackLocalFile(workspace)

		const resolved = resolveFrom({ workspace })

		expect({
			values: resolved.values.map((each) => [each.key, each.value, each.source.kind]),
			refusals: resolved.refusals,
		}).toEqual({
			values: [['editor', 'vim', 'personal']],
			refusals: [{ file: localFileOf(workspace), line: 0, problem: TRACKED_TEXT }],
		})
	})

	it("R4 a repository whose index git cannot read -> one finding holding git's first line, no value", () => {
		const workspace = createSettingsWorkspace({ local: 'schema: 1\neditor: zed\n' })
		writeFileSync(join(commonGitFolderOf(workspace.root), 'index'), 'not an index')

		const resolved = resolveFrom({ workspace })

		expect(resolved.values).toEqual([])
		expect(resolved.refusals).toEqual([
			{
				file: localFileOf(workspace),
				line: 0,
				problem: expect.stringMatching(
					/^not judged by git: fatal: .*index file smaller than expected; its settings are not read$/,
				),
			},
		])
	})

	it('R5 a tracked local file that is not YAML -> the state refusal only, no parser finding', () => {
		const workspace = createSettingsWorkspace({ local: `editor: [${MARKER}\n` })
		trackLocalFile(workspace)

		const resolved = resolveFrom({ workspace })

		expect(resolved.refusals).toEqual([
			{ file: localFileOf(workspace), line: 0, problem: TRACKED_TEXT },
		])
		expect(JSON.stringify(resolved.refusals)).not.toContain(MARKER)
	})

	it("R6 the same tracked file resolved from a linked worktree's root -> the same refusal", () => {
		const workspace = createSettingsWorkspace({ local: 'schema: 1\neditor: zed\n' })
		// the linked worktree exists before the file is committed: its checkout holds no copy of its own
		const linked = addLinkedWorktree(workspace)
		trackLocalFile(workspace)

		const resolved = resolveFrom({ workspace, root: linked })

		expect({ values: resolved.values, refusals: resolved.refusals }).toEqual({
			values: [],
			refusals: [{ file: localFileOf(workspace), line: 0, problem: TRACKED_TEXT }],
		})
	})
})
