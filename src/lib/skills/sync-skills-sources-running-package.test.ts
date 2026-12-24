import { CLI, CORE } from '../../../test/sync-skills-sources-fixtures.constants.ts'
import { attemptDiscover, build } from '../../../test/sync-skills-sources-fixtures.ts'

import { describe, expect, it } from 'vitest'

import type { Discovered, DiscoverCase } from '../../../test/sync-skills-sources-fixtures.types.ts'

const outcomeCases: [string, DiscoverCase, Discovered | { error: string }][] = [
	[
		'an installed cli that ships nothing and no other origin shipping the name -> the running package supplies it and is marked',
		{
			cwd: 'app',
			running: 'npx-cache/cli',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CLI] },
				{ folder: 'app/node_modules/@dialecte/cli', name: CLI },
				{ folder: 'npx-cache/cli', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: ['dialecte-lot <- @dialecte/cli (npx-cache/cli/skills/dialecte-lot)'],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: ['dialecte-lot'],
		},
	],
	[
		'no cli dependency (an undeclared cli folder is hoisted beside it) and a core shipping other skills -> the undeclared folder is not read and the running package supplies only the names no origin ships',
		{
			cwd: 'app',
			running: 'npx-cache/cli',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CORE] },
				{ folder: 'app/node_modules/@dialecte/core', name: CORE, skills: ['dialecte'] },
				{ folder: 'app/node_modules/@dialecte/cli', name: CLI, skills: ['dialecte-lot'] },
				{ folder: 'npx-cache/cli', name: CLI, skills: ['dialecte-lot', 'dialecte-contributing'] },
			],
		},
		{
			sources: [
				'dialecte <- @dialecte/core (app/node_modules/@dialecte/core/skills/dialecte)',
				'dialecte-contributing <- @dialecte/cli (npx-cache/cli/skills/dialecte-contributing)',
				'dialecte-lot <- @dialecte/cli (npx-cache/cli/skills/dialecte-lot)',
			],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: ['dialecte-contributing', 'dialecte-lot'],
		},
	],
	[
		'an installed cli already shipping the name and a running package shipping it too -> the installed copy is used and the running package supplies nothing',
		{
			cwd: 'app',
			running: 'npx-cache/cli',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CLI] },
				{ folder: 'app/node_modules/@dialecte/cli', name: CLI, skills: ['dialecte-lot'] },
				{ folder: 'npx-cache/cli', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: [
				'dialecte-lot <- @dialecte/cli (app/node_modules/@dialecte/cli/skills/dialecte-lot)',
			],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'an installed old core shipping the name and a running package shipping it too -> the installed copy is used and the running package supplies nothing',
		{
			cwd: 'app',
			running: 'npx-cache/cli',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CORE] },
				{ folder: 'app/node_modules/@dialecte/core', name: CORE, skills: ['dialecte-lot'] },
				{ folder: 'npx-cache/cli', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: [
				'dialecte-lot <- @dialecte/core (app/node_modules/@dialecte/core/skills/dialecte-lot)',
			],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'a cwd package that is not the cli ships its own skill, also shipped by the running package, and the running package ships one more -> the own copy is used and the running package supplies only the other name, marked',
		{
			cwd: 'app',
			running: 'npx-cache/cli',
			packages: [
				{ folder: 'app', name: 'my-package', dependencies: [], skills: ['dialecte-lot'] },
				{ folder: 'npx-cache/cli', name: CLI, skills: ['dialecte-lot', 'dialecte-contributing'] },
			],
		},
		{
			sources: [
				'dialecte-contributing <- @dialecte/cli (npx-cache/cli/skills/dialecte-contributing)',
				'dialecte-lot <- my-package (app/skills/dialecte-lot)',
			],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: ['dialecte-contributing'],
		},
	],
	[
		'a running package folder that is the cwd package folder -> one source, not a duplicate',
		{
			cwd: 'cli-repo',
			running: 'cli-repo',
			packages: [{ folder: 'cli-repo', name: CLI, dependencies: [], skills: ['dialecte-lot'] }],
		},
		{
			sources: ['dialecte-lot <- @dialecte/cli (cli-repo/skills/dialecte-lot)'],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'a running package reached through a symlink to the cwd package folder -> one source, not a duplicate',
		{
			cwd: 'cli-repo',
			running: 'running-link',
			links: [['running-link', 'cli-repo']],
			packages: [{ folder: 'cli-repo', name: CLI, dependencies: [], skills: ['dialecte-lot'] }],
		},
		{
			sources: ['dialecte-lot <- @dialecte/cli (cli-repo/skills/dialecte-lot)'],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'a running package folder that is the installed cli folder -> one source, not a duplicate',
		{
			cwd: 'app',
			running: 'app/node_modules/@dialecte/cli',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CLI] },
				{ folder: 'app/node_modules/@dialecte/cli', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: [
				'dialecte-lot <- @dialecte/cli (app/node_modules/@dialecte/cli/skills/dialecte-lot)',
			],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'workspace folders given with a running package -> each origin is named by its package.json name, the folder name when none, and no running package is added',
		{
			cwd: 'app',
			from: 'workspace',
			running: 'npx-cache/cli',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [] },
				{ folder: 'workspace/named-folder', name: 'pkg-named', skills: ['named-skill'] },
				{ folder: 'workspace/bare-folder', skills: ['bare-skill'] },
				{ folder: 'npx-cache/cli', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		{
			sources: [
				'bare-skill <- bare-folder (workspace/bare-folder/skills/bare-skill)',
				'named-skill <- pkg-named (workspace/named-folder/skills/named-skill)',
			],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'the cwd package is the cli, a skill it once shipped is deleted from its skills folder, and the running package (a different folder, the main checkout) still ships that skill -> the running package supplies nothing, so the deleted skill is not installed',
		{
			cwd: 'cli-repo',
			running: 'main-checkout/cli',
			packages: [
				{ folder: 'cli-repo', name: CLI, dependencies: [], skills: ['dialecte-lot'] },
				{
					folder: 'main-checkout/cli',
					name: CLI,
					skills: ['dialecte-lot', 'dialecte-contributing'],
				},
			],
		},
		{
			sources: ['dialecte-lot <- @dialecte/cli (cli-repo/skills/dialecte-lot)'],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
]

describe('discoverSkillSources, the running package', () => {
	it.each(outcomeCases)('%s', (_title, testCase, expected) => {
		build(testCase)

		expect(attemptDiscover(testCase)).toEqual(expected)
	})
})
