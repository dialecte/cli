import { CLI, CORE } from '../../../test/sync-skills-sources-fixtures.constants.ts'
import { attemptDiscover, build } from '../../../test/sync-skills-sources-fixtures.ts'

import { describe, expect, it } from 'vitest'

import type { Discovered, DiscoverCase } from '../../../test/sync-skills-sources-fixtures.types.ts'

const outcomeCases: [string, DiscoverCase, Discovered | { error: string }][] = [
	[
		'a cwd package with its own skills folder -> its skills are taken as an origin named by its package.json name',
		{
			cwd: 'app',
			packages: [{ folder: 'app', name: 'my-package', dependencies: [], skills: ['own'] }],
		},
		{
			sources: ['own <- my-package (app/skills/own)'],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'a cwd package with its own skills and a dependency with others -> both origins are taken',
		{
			cwd: 'app',
			packages: [
				{ folder: 'app', name: 'my-package', dependencies: [CORE], skills: ['own'] },
				{ folder: 'app/node_modules/@dialecte/core', name: CORE, skills: ['dialecte'] },
			],
		},
		{
			sources: [
				'dialecte <- @dialecte/core (app/node_modules/@dialecte/core/skills/dialecte)',
				'own <- my-package (app/skills/own)',
			],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'a cwd without a package.json and a skills folder -> that folder is not read',
		{
			cwd: 'app',
			from: 'workspace',
			packages: [
				{ folder: 'app', skills: ['stray'] },
				{ folder: 'workspace/one', name: 'pkg-one', skills: ['one-skill'] },
			],
		},
		{
			sources: ['one-skill <- pkg-one (workspace/one/skills/one-skill)'],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'an installed cli that ships skills -> its skills are taken as the cli origin',
		{
			cwd: 'app',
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
		'an installed old cli shipping nothing and an installed old core shipping the name, with a running package shipping it too -> the core copy is used and the running package supplies nothing',
		{
			cwd: 'app',
			running: 'npx-cache/cli',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [CLI, CORE] },
				{ folder: 'app/node_modules/@dialecte/cli', name: CLI },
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
		'--from a workspace whose folder is the cwd package folder -> one source, not a duplicate, and no throw',
		{
			cwd: 'workspace/cli-folder',
			from: 'workspace',
			packages: [
				{ folder: 'workspace/cli-folder', name: CLI, dependencies: [], skills: ['dialecte-lot'] },
			],
		},
		{
			sources: ['dialecte-lot <- @dialecte/cli (workspace/cli-folder/skills/dialecte-lot)'],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
	[
		'--from a workspace and a cwd package outside it with its own skills -> the cwd skills are taken too',
		{
			cwd: 'app',
			from: 'workspace',
			packages: [
				{ folder: 'app', name: 'my-package', dependencies: [], skills: ['own'] },
				{ folder: 'workspace/one', name: 'pkg-one', skills: ['one-skill'] },
			],
		},
		{
			sources: [
				'one-skill <- pkg-one (workspace/one/skills/one-skill)',
				'own <- my-package (app/skills/own)',
			],
			missingDependencies: [],
			ignored: [],
			fromRunningPackage: [],
		},
	],
]

describe('discoverSkillSources, own, installed and workspace origins', () => {
	it.each(outcomeCases)('%s', (_title, testCase, expected) => {
		build(testCase)

		expect(attemptDiscover(testCase)).toEqual(expected)
	})
})
