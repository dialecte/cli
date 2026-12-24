import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'

import { discoverSkillSources } from './sync-skills.ts'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { DiscoveredSkillSources } from './sync-skills.types.ts'

// Disk reads are tiny (a handful of temporary folders): no timeout constant needed.

/** One package folder of a fixture, relative to the temporary root. */
type PackageSpec = {
	folder: string
	name?: string
	dependencies?: string[]
	skills?: string[]
}

type DiscoverCase = {
	packages: PackageSpec[]
	/** `[link, target]`, both relative to the root. */
	links?: [string, string][]
	/** Relative to the root. */
	cwd: string
	from?: string
	running?: string
}

type Discovered = {
	sources: string[]
	missingDependencies: string[]
	ignored: DiscoveredSkillSources['ignored']
	fromRunningPackage: DiscoveredSkillSources['fromRunningPackage']
}

let root: string

beforeEach(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), 'dialecte-skill-sources-')))
})

afterEach(() => {
	rmSync(root, { recursive: true, force: true })
})

function build(testCase: DiscoverCase): void {
	for (const spec of testCase.packages) {
		const folder = join(root, spec.folder)
		mkdirSync(folder, { recursive: true })
		const manifest = {
			...(spec.name === undefined ? {} : { name: spec.name }),
			dependencies: Object.fromEntries((spec.dependencies ?? []).map((name) => [name, '1'])),
		}
		if (spec.name !== undefined || spec.dependencies !== undefined)
			writeFileSync(join(folder, 'package.json'), JSON.stringify(manifest))
		for (const skill of spec.skills ?? []) {
			mkdirSync(join(folder, 'skills', skill), { recursive: true })
			writeFileSync(join(folder, 'skills', skill, 'SKILL.md'), `---\nname: ${skill}\n---\n`)
		}
	}
	for (const [link, target] of testCase.links ?? [])
		symlinkSync(join(root, target), join(root, link))
}

function discover(testCase: DiscoverCase): DiscoveredSkillSources {
	return discoverSkillSources({
		cwd: join(root, testCase.cwd),
		...(testCase.from === undefined ? {} : { from: join(root, testCase.from) }),
		...(testCase.running === undefined ? {} : { runningPackage: join(root, testCase.running) }),
	})
}

/** A discovery that throws is described by its message, so an unexpected throw is an assertion failure. */
function attemptDiscover(testCase: DiscoverCase): Discovered | { error: string } {
	try {
		return describeDiscovered(discover(testCase))
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		return { error: message.replaceAll(`${root}/`, '') }
	}
}

function describeDiscovered(discovered: DiscoveredSkillSources): Discovered {
	return {
		sources: discovered.sources
			.map((source) => `${source.name} <- ${source.origin} (${relative(root, source.path)})`)
			.sort(),
		missingDependencies: discovered.missingDependencies,
		ignored: [...discovered.ignored].sort((a, b) =>
			`${a.name} ${a.origin}`.localeCompare(`${b.name} ${b.origin}`),
		),
		fromRunningPackage: [...discovered.fromRunningPackage].sort(),
	}
}

const CLI = '@dialecte/cli'
const CORE = '@dialecte/core'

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

describe('discoverSkillSources', () => {
	it.each(outcomeCases)('%s', (_title, testCase, expected) => {
		build(testCase)

		expect(attemptDiscover(testCase)).toEqual(expected)
	})
})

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
