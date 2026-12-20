/** The `.dialecterc.local` layer: its place, its precedence, what it refuses. */
import { realpathSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { addLinkedWorktree, createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from './__tests__/settings-workspace.types.ts'
import type { ConfigContext } from './config.types.ts'

/** The context of a call from `root` on a workspace, on the host platform. */
function contextOf(params: { workspace: SettingsWorkspace; root?: string }): ConfigContext {
	const { workspace } = params
	return {
		root: params.root ?? workspace.root,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	}
}

/** The local file as the reader names it: the real path (git reports the common folder resolved). */
function localFileOf(workspace: SettingsWorkspace): string {
	return join(realpathSync.native(workspace.root), '.dialecterc.local')
}

const ANY_PROBLEM = expect.stringMatching(/\S/) as unknown as string

describe('.dialecterc.local', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a value beats the repos entry and the top level, its source is local with its line', () => {
		const workspace = createSettingsWorkspace({
			personal: 'schema: 1\neditor: zed\nrepos:\n  github.com/example/repo:\n    editor: code\n',
			local: 'schema: 1\neditor: vim\n',
		})

		expect(resolveConfig(contextOf({ workspace })).values).toEqual([
			{
				key: 'editor',
				value: 'vim',
				source: { kind: 'local', file: localFileOf(workspace), line: 2 },
			},
		])
	})

	it('a linked worktree reads the main checkout’s file', () => {
		const workspace = createSettingsWorkspace({ local: 'schema: 1\neditor: vim\n' })
		const linked = addLinkedWorktree(workspace)

		expect(resolveConfig(contextOf({ workspace, root: linked })).values).toEqual([
			{
				key: 'editor',
				value: 'vim',
				source: { kind: 'local', file: localFileOf(workspace), line: 2 },
			},
		])
	})

	it('corpora, a private list and a project key → refused on their line with their texts, no value', () => {
		const workspace = createSettingsWorkspace({
			local:
				'schema: 1\ncorpora:\n  a:\n    xsd: /x\nforbiddenWords: [a]\ngate:\n  fast: [check]\n',
		})
		const file = localFileOf(workspace)

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [
				{
					file,
					line: 2,
					key: 'corpora',
					problem:
						"'corpora' cannot be set in .dialecterc.local: set it in the personal config.yml",
				},
				{
					file,
					line: 5,
					key: 'forbiddenWords',
					problem:
						"'forbiddenWords' cannot be set in .dialecterc.local: set it in the personal config.yml",
				},
				{
					file,
					line: 6,
					key: 'gate',
					problem:
						"'gate' is a project setting: it belongs in .dialecterc, not in .dialecterc.local",
				},
			],
			values: [],
		})
	})

	it('repos: inside it → refused on its line', () => {
		const workspace = createSettingsWorkspace({
			local: 'schema: 1\nrepos:\n  github.com/example/repo:\n    editor: code\n',
		})

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [
				{
					file: localFileOf(workspace),
					line: 2,
					key: 'repos',
					problem:
						"'repos' holds per-repository overrides of the personal config.yml; .dialecterc.local is already this repository's",
				},
			],
			values: [],
		})
	})

	it.each([
		{ name: 'without schema', local: 'editor: vim\n', line: 1, key: 'schema' },
		{ name: 'schema 2', local: 'schema: 2\neditor: vim\n', line: 1, key: 'schema' },
		{ name: 'broken YAML', local: 'schema: 1\neditor: vim\neditor: x\n', line: 3, key: undefined },
	])('$name → a file-level refusal, no value from it', ({ local, line, key }) => {
		const workspace = createSettingsWorkspace({ local, personal: 'schema: 1\neditor: zed\n' })

		const resolved = resolveConfig(contextOf({ workspace }))

		expect({
			refusals: resolved.refusals,
			values: resolved.values.map((value) => [value.key, value.value, value.source.kind]),
		}).toEqual({
			refusals: [{ file: localFileOf(workspace), line, key, problem: ANY_PROBLEM }],
			values: [['editor', 'zed', 'personal']],
		})
	})

	it('outside a git repository → no local file read, no finding', () => {
		const workspace = createSettingsWorkspace()
		const root = temporaryFolder('dialecte-no-repository-')
		writeFileSync(join(root, '.dialecterc.local'), 'schema: 1\neditor: vim\n')

		const resolved = resolveConfig(contextOf({ workspace, root }))

		expect({ values: resolved.values, findings: resolved.findings }).toEqual({
			values: [],
			findings: [],
		})
	})

	it('a repository whose git folder is not named .git → no local file read, no finding', () => {
		const workspace = createSettingsWorkspace()
		const root = createScratchRepository()
		const gitDir = join(temporaryFolder('dialecte-git-dir-'), 'elsewhere')
		renameSync(join(root, '.git'), gitDir)
		writeFileSync(join(root, '.git'), `gitdir: ${gitDir}\n`)
		writeFileSync(join(root, '.dialecterc.local'), 'schema: 1\neditor: vim\n')
		writeFileSync(join(dirname(gitDir), '.dialecterc.local'), 'schema: 1\neditor: vim\n')

		const resolved = resolveConfig(contextOf({ workspace, root }))

		expect({ values: resolved.values, findings: resolved.findings }).toEqual({
			values: [],
			findings: [],
		})
	})
})
