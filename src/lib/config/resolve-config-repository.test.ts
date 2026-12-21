/** A git failure that hides the policy file: the refusal, the personal values dropped, the project layer kept. */
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { ConfigRefusal } from './config-refusal.ts'
import { readPolicySettings } from './read-policy-settings.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from './__tests__/settings-workspace.types.ts'
import type { ConfigContext, ConfigKeySpec } from './config.types.ts'

const KEYS: readonly ConfigKeySpec[] = [
	{
		key: 'p',
		layer: 'project',
		description: 'a project setting of the test',
		problemOf: () => undefined,
	},
	{
		key: 'a',
		layer: 'personal',
		description: 'a personal setting of the test',
		problemOf: () => undefined,
	},
]

const UNREADABLE_PREFIX =
	/^the policy file cannot be located, so no policy or personal value is used: /
const GIT_FATAL_PREFIX =
	/^the policy file cannot be located, so no policy or personal value is used: git rev-parse --path-format=absolute --git-common-dir: fatal: /

/** The context of a call from `root` on a workspace, on the host platform, over the test registry. */
function contextOf(params: {
	workspace: SettingsWorkspace
	root: string
	layers?: ConfigContext['layers']
}): ConfigContext {
	const { workspace } = params
	return {
		root: params.root,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
		keys: KEYS,
		layers: params.layers,
	}
}

/** A repository whose `.git` file names a folder that is gone, with the project file `p: 1`. */
function createBrokenRepository(): { workspace: SettingsWorkspace; root: string } {
	const workspace = createSettingsWorkspace({
		project: 'schema: 1\np: 1\n',
		personal: 'schema: 1\na: 3\n',
	})
	const root = createScratchRepository()
	const gitDir = join(temporaryFolder('dialecte-git-dir-'), 'elsewhere')
	renameSync(join(root, '.git'), gitDir)
	writeFileSync(join(root, '.git'), `gitdir: ${gitDir}\n`)
	rmSync(gitDir, { recursive: true })
	writeFileSync(join(root, '.dialecterc'), 'schema: 1\np: 1\n')
	return { workspace, root }
}

describe('a git failure that hides the policy file', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('git fails for another reason → one refusal naming the git fatal prefix, the personal value dropped, the project value kept', () => {
		const { workspace, root } = createBrokenRepository()

		const resolved = resolveConfig(contextOf({ workspace, root }))

		expect({
			refusals: resolved.refusals,
			values: resolved.values.map((value) => [value.key, value.value, value.source.kind]),
			policy: resolved.policy,
		}).toEqual({
			refusals: [{ file: 'git', line: 0, problem: expect.stringMatching(GIT_FATAL_PREFIX) }],
			values: [['p', 1, 'project']],
			policy: undefined,
		})
	})

	it('the refusal reaches the readers → the policy reader throws it', () => {
		const { workspace, root } = createBrokenRepository()

		function read() {
			return readPolicySettings(contextOf({ workspace, root }))
		}

		expect(read).toThrow(ConfigRefusal)
		expect(read).toThrow(/^git:0: the policy file cannot be located/)
	})

	it('a root that does not exist → one refusal, no value', () => {
		const workspace = createSettingsWorkspace()
		const root = join(temporaryFolder('dialecte-missing-root-'), 'absent')

		const resolved = resolveConfig(contextOf({ workspace, root, layers: ['policy'] }))

		expect({ refusals: resolved.refusals, values: resolved.values }).toEqual({
			refusals: [{ file: 'git', line: 0, problem: expect.stringMatching(UNREADABLE_PREFIX) }],
			values: [],
		})
	})

	it('no local file is read beside an unreadable repository', () => {
		const { workspace, root } = createBrokenRepository()
		writeFileSync(join(root, '.dialecterc.local'), 'schema: 1\na: 9\n')

		const resolved = resolveConfig(contextOf({ workspace, root }))

		expect({
			localValues: resolved.values.filter((value) => value.source.kind === 'local'),
			localFindings: resolved.findings.filter((finding) =>
				finding.file.endsWith('.dialecterc.local'),
			),
		}).toEqual({ localValues: [], localFindings: [] })
	})

	it('a project-only resolution → the project value, no finding', () => {
		const { workspace, root } = createBrokenRepository()

		const resolved = resolveConfig(contextOf({ workspace, root, layers: ['project'] }))

		expect({
			values: resolved.values.map((value) => [value.key, value.value, value.source.kind]),
			findings: resolved.findings,
		}).toEqual({ values: [['p', 1, 'project']], findings: [] })
	})
})
