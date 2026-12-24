import { CLI, CORE } from '../../../test/sync-skills-sources-fixtures.constants.ts'
import { build, discover } from '../../../test/sync-skills-sources-fixtures.ts'

import { describe, expect, it } from 'vitest'

import type { DiscoverCase } from '../../../test/sync-skills-sources-fixtures.types.ts'

const kindCases: [string, DiscoverCase, string[]][] = [
	[
		'a cwd package with its own skills folder -> its source is tagged own',
		{
			cwd: 'app',
			packages: [{ folder: 'app', name: 'my-package', dependencies: [], skills: ['own'] }],
		},
		['own <- my-package: own'],
	],
	[
		'an installed dependency shipping a skill -> its source is tagged installed',
		{
			cwd: 'app',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CORE] },
				{ folder: 'app/node_modules/@dialecte/core', name: CORE, skills: ['dialecte'] },
			],
		},
		['dialecte <- @dialecte/core: installed'],
	],
	[
		'--from a workspace folder shipping a skill -> its source is tagged workspace',
		{
			cwd: 'app',
			from: 'workspace',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [] },
				{ folder: 'workspace/cli-folder', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		['dialecte-lot <- @dialecte/cli: workspace'],
	],
	[
		'--from a workspace folder and a cwd package with its own skills -> the cwd skill is tagged own, the workspace skill workspace',
		{
			cwd: 'app',
			from: 'workspace',
			packages: [
				{ folder: 'app', name: 'my-package', dependencies: [], skills: ['own'] },
				{ folder: 'workspace/core-folder', name: CORE, skills: ['dialecte'] },
			],
		},
		['dialecte <- @dialecte/core: workspace', 'own <- my-package: own'],
	],
	[
		'a running package supplying a name no origin ships -> its source is tagged running',
		{
			cwd: 'app',
			running: 'npx-cache/cli',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CORE] },
				{ folder: 'app/node_modules/@dialecte/core', name: CORE, skills: ['dialecte'] },
				{ folder: 'npx-cache/cli', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		['dialecte <- @dialecte/core: installed', 'dialecte-lot <- @dialecte/cli: running'],
	],
]

describe('discoverSkillSources, origin kind', () => {
	it.each(kindCases)('%s', (_title, testCase, expected) => {
		build(testCase)

		expect(
			discover(testCase)
				.sources.map((source) => `${source.name} <- ${source.origin}: ${source.kind}`)
				.sort(),
		).toEqual(expected)
	})
})
