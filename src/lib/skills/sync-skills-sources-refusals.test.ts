import { CLI } from '../../../test/sync-skills-sources-fixtures.constants.ts'
import { attemptDiscover, build } from '../../../test/sync-skills-sources-fixtures.ts'

import { describe, expect, it } from 'vitest'

import type { Discovered, DiscoverCase } from '../../../test/sync-skills-sources-fixtures.types.ts'

const outcomeCases: [string, DiscoverCase, Discovered | { error: string }][] = [
	[
		'a cwd package and a dependency, neither being the cli, shipping one name -> it throws naming both origins',
		{
			cwd: 'app',
			packages: [
				{ folder: 'app', name: 'my-package', dependencies: ['other'], skills: ['shared'] },
				{ folder: 'app/node_modules/other', name: 'other', skills: ['shared'] },
			],
		},
		{ error: 'skill "shared" is shipped by both my-package and other' },
	],
	[
		'two workspace folders with distinct package names and one skill name, neither being the cli -> it throws naming both package names',
		{
			cwd: 'app',
			from: 'workspace',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [] },
				{ folder: 'workspace/a-folder', name: 'pkg-a', skills: ['shared'] },
				{ folder: 'workspace/b-folder', name: 'pkg-b', skills: ['shared'] },
			],
		},
		{ error: 'skill "shared" is shipped by both pkg-a and pkg-b' },
	],
	[
		'two workspace folders with one package name -> it throws naming the package and both folders, sorted by folder name',
		{
			cwd: 'app',
			from: 'workspace',
			packages: [
				{ folder: 'app', name: 'app', dependencies: [] },
				{ folder: 'workspace/a-folder', name: 'pkg-same', skills: ['first'] },
				{ folder: 'workspace/b-folder', name: 'pkg-same', skills: ['second'] },
			],
		},
		{ error: 'two workspace folders named pkg-same: a-folder and b-folder' },
	],
	[
		'the cwd package is the cli shipping a skill and an installed cli shipping the same name -> it throws naming both skill folders',
		{
			cwd: 'cli-repo',
			packages: [
				{ folder: 'cli-repo', name: CLI, dependencies: [CLI], skills: ['dialecte-lot'] },
				{ folder: 'cli-repo/node_modules/@dialecte/cli', name: CLI, skills: ['dialecte-lot'] },
			],
		},
		{
			error:
				'skill "dialecte-lot" is shipped by two copies of @dialecte/cli: cli-repo/skills/dialecte-lot and cli-repo/node_modules/@dialecte/cli/skills/dialecte-lot',
		},
	],
]

describe('discoverSkillSources, refusals', () => {
	it.each(outcomeCases)('%s', (_title, testCase, expected) => {
		build(testCase)

		expect(attemptDiscover(testCase)).toEqual(expected)
	})
})
