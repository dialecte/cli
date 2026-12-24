import { CLI, CORE } from '../../../test/sync-skills-sources-fixtures.constants.ts'
import { attemptDiscover, build } from '../../../test/sync-skills-sources-fixtures.ts'

import { describe, expect, it } from 'vitest'

import type { Discovered, DiscoverCase } from '../../../test/sync-skills-sources-fixtures.types.ts'

const outcomeCases: [string, DiscoverCase, Discovered | { error: string }][] = [
	[
		'the cli and core both installed and both shipping the name -> the cli copy is used and the core copy is ignored with its origin',
		{
			cwd: 'app',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CORE, CLI] },
				{
					folder: 'app/node_modules/@dialecte/core',
					name: CORE,
					skills: ['dialecte', 'dialecte-lot'],
				},
				{ folder: 'app/node_modules/@dialecte/cli', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: [
				'dialecte <- @dialecte/core (app/node_modules/@dialecte/core/skills/dialecte)',
				'dialecte-lot <- @dialecte/cli (app/node_modules/@dialecte/cli/skills/dialecte-lot)',
			],
			missingDependencies: [],
			ignored: [{ name: 'dialecte-lot', origin: CORE, kept: CLI }],
			fromRunningPackage: [],
		},
	],
	[
		'the cli listed before core in the dependencies and both shipping the name -> the cli copy is used and the core copy is ignored',
		{
			cwd: 'app',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CLI, CORE] },
				{ folder: 'app/node_modules/@dialecte/cli', name: CLI, skills: ['dialecte-lot'] },
				{ folder: 'app/node_modules/@dialecte/core', name: CORE, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: [
				'dialecte-lot <- @dialecte/cli (app/node_modules/@dialecte/cli/skills/dialecte-lot)',
			],
			missingDependencies: [],
			ignored: [{ name: 'dialecte-lot', origin: CORE, kept: CLI }],
			fromRunningPackage: [],
		},
	],
	[
		'the cwd being the cli package and an installed core shipping the same name -> the own copy is used and the core copy is ignored',
		{
			cwd: 'cli-repo',
			packages: [
				{ folder: 'cli-repo', name: CLI, dependencies: [CORE], skills: ['dialecte-lot'] },
				{ folder: 'cli-repo/node_modules/@dialecte/core', name: CORE, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: ['dialecte-lot <- @dialecte/cli (cli-repo/skills/dialecte-lot)'],
			missingDependencies: [],
			ignored: [{ name: 'dialecte-lot', origin: CORE, kept: CLI }],
			fromRunningPackage: [],
		},
	],
	[
		'a cwd package that is not the cli and a dependency that is the cli both shipping the name -> the cli copy is used and the own copy is ignored',
		{
			cwd: 'app',
			packages: [
				{ folder: 'app', name: 'my-package', dependencies: [CLI], skills: ['dialecte-lot'] },
				{ folder: 'app/node_modules/@dialecte/cli', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: [
				'dialecte-lot <- @dialecte/cli (app/node_modules/@dialecte/cli/skills/dialecte-lot)',
			],
			missingDependencies: [],
			ignored: [{ name: 'dialecte-lot', origin: 'my-package', kept: CLI }],
			fromRunningPackage: [],
		},
	],
	[
		'two workspace folders with core and the cli both shipping the name -> the folder named by the cli package is used and the other is ignored',
		{
			cwd: 'app',
			from: 'workspace',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [] },
				{ folder: 'workspace/core-folder', name: CORE, skills: ['dialecte-lot'] },
				{ folder: 'workspace/cli-folder', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: ['dialecte-lot <- @dialecte/cli (workspace/cli-folder/skills/dialecte-lot)'],
			missingDependencies: [],
			ignored: [{ name: 'dialecte-lot', origin: CORE, kept: CLI }],
			fromRunningPackage: [],
		},
	],
]

describe('discoverSkillSources, the cli copy winning', () => {
	it.each(outcomeCases)('%s', (_title, testCase, expected) => {
		build(testCase)

		expect(attemptDiscover(testCase)).toEqual(expected)
	})
})
