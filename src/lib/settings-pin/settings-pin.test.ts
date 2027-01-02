/**
 * The two halves of a settings pin: which source changes which hash, what is refused, what never is. HOME and
 * XDG_CONFIG_HOME are a case's own folders.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { WORKSPACE_REPO_KEY } from '../../../test/config-workspace.constants.ts'
import { SUITE_GIT_CONFIG_FILE } from '../../../test/git-environment.constants.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { stableJson } from '../../factory/stable-json.ts'
import { createSettingsWorkspace } from '../config/__tests__/settings-workspace.ts'
import { STATIONS } from '../stations/station-agents.constants.ts'
import { settingsPinOf } from './settings-pin.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SettingsWorkspace } from '../config/__tests__/settings-workspace.types.ts'

/** The settings files of a case; null or left out: no such file. */
type Files = {
	personal?: string | null
	local?: string | null
	project?: string | null
	packageJson?: string | null
	dialecteJson?: string | null
	policy?: string | null
}

const HASH = expect.stringMatching(/^[0-9a-f]{64}$/)

afterEach(() => {
	vi.unstubAllEnvs()
})

function hashOf(value: unknown): string {
	return createHash('sha256').update(stableJson(value)).digest('hex')
}

const PROFILES = hashOf(STATIONS.map(({ name, tier, access }) => ({ name, tier, access })))

/** The place of each file of a workspace. */
function placesOf(workspace: SettingsWorkspace): Record<keyof Files, string> {
	return {
		personal: workspace.personalFile,
		local: workspace.localFile,
		project: workspace.projectFile,
		packageJson: workspace.packageJsonFile,
		dialecteJson: workspace.dialecteJsonFile,
		policy: workspace.policyFile,
	}
}

/** Writes each file named, removes each one set to null. */
function writeSettings(params: { workspace: SettingsWorkspace; files: Files }): void {
	const places = placesOf(params.workspace)
	for (const [name, text] of Object.entries(params.files)) {
		const file = places[name as keyof Files]
		rmSync(file, { recursive: true, force: true })
		if (text === null || text === undefined) continue
		mkdirSync(dirname(file), { recursive: true })
		writeFileSync(file, text)
	}
}

/** A scratch repository holding `files`, its config folder and an empty home in the environment. */
function workspaceOf(files: Files): SettingsWorkspace {
	const workspace = createSettingsWorkspace()
	writeSettings({ workspace, files })
	vi.stubEnv('HOME', workspace.home)
	vi.stubEnv('USERPROFILE', workspace.home)
	vi.stubEnv('XDG_CONFIG_HOME', workspace.environment.XDG_CONFIG_HOME)
	return workspace
}

/** The pin read, or what the reading threw, so that a throw fails the assertion. */
function pinOrThrownOf(root: string): unknown {
	try {
		return settingsPinOf({ root })
	} catch (error) {
		return error
	}
}

/** The four hashes of a read, undefined when it holds no pin. */
function hashesOf(read: unknown): Record<string, unknown> | undefined {
	if (typeof read !== 'object' || read === null || !('repository' in read)) return undefined
	const pin = read as { repository: object; personal: object }
	return { ...pin.repository, ...pin.personal }
}

const BASE: Files = {
	personal: 'schema: 1\neditor: zed\nload:\n  budget: 4\n',
	local: 'schema: 1\nhost: github\n',
	project: 'schema: 1\nbaseBranch: main\nnamespace: Core\n',
	packageJson:
		'{ "name": "x", "version": "1.0.0", "dialecte": { "baseBranch": "main", "entry": "a" } }\n',
	dialecteJson: '{ "gate": [] }\n',
	policy: '{ "schema": 1, "bounds": { "load.budget": { "max": 8 } }, "settings": {} }\n',
}

describe('settingsPinOf: what each hash holds', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('every home filled -> the four hashes of the values of each', () => {
		const workspace = workspaceOf(BASE)

		expect(pinOrThrownOf(workspace.root)).toStrictEqual({
			repository: {
				code: hashOf({
					packageJson: { baseBranch: 'main', entry: 'a' },
					dialecteJson: BASE.dialecteJson,
					dialecterc: { baseBranch: 'main', namespace: 'Core' },
				}),
				profiles: PROFILES,
				policy: hashOf(JSON.parse(BASE.policy ?? '')),
			},
			personal: { personal: hashOf({ editor: 'zed', load: { budget: 4 }, host: 'github' }) },
		})
	})

	it('no settings at all -> the hashes of empty settings, no policy', () => {
		const workspace = workspaceOf({})

		expect(pinOrThrownOf(workspace.root)).toStrictEqual({
			repository: {
				code: hashOf({ packageJson: null, dialecteJson: null, dialecterc: {} }),
				profiles: PROFILES,
				policy: null,
			},
			personal: { personal: hashOf({}) },
		})
	})
})

const ROWS: { name: string; before: Files; edit: Files; changed: string[] }[] = [
	{
		name: 'config.yml edited: personal',
		before: BASE,
		edit: { personal: 'schema: 1\neditor: vim\nload:\n  budget: 4\n' },
		changed: ['personal'],
	},
	{
		name: 'a repos entry of this repository added: personal',
		before: BASE,
		edit: {
			personal: `schema: 1\neditor: zed\nload:\n  budget: 4\nrepos:\n  ${WORKSPACE_REPO_KEY}:\n    editor: vim\n`,
		},
		changed: ['personal'],
	},
	{
		name: '.dialecterc.local edited: personal',
		before: BASE,
		edit: { local: 'schema: 1\nhost: github\npersonProcesses:\n  - zed\n' },
		changed: ['personal'],
	},
	{
		name: '.dialecterc edited: code',
		before: BASE,
		edit: { project: 'schema: 1\nbaseBranch: trunk\nnamespace: Core\n' },
		changed: ['code'],
	},
	{
		name: 'package.json dialecte edited: code',
		before: BASE,
		edit: { packageJson: '{ "dialecte": { "baseBranch": "trunk", "entry": "a" } }\n' },
		changed: ['code'],
	},
	{
		name: 'package.json edited outside dialecte: none',
		before: BASE,
		edit: {
			packageJson:
				'{ "name": "y", "version": "2.0.0", "dialecte": { "baseBranch": "main", "entry": "a" } }\n',
		},
		changed: [],
	},
	{
		name: 'dialecte.json edited: code',
		before: BASE,
		edit: { dialecteJson: '{ "gate": ["lint"] }\n' },
		changed: ['code'],
	},
	{
		name: 'dialecte.json removed: code',
		before: BASE,
		edit: { dialecteJson: null },
		changed: ['code'],
	},
	{
		name: 'a policy added: policy',
		before: { ...BASE, policy: null },
		edit: { policy: BASE.policy },
		changed: ['policy'],
	},
	{
		name: 'the policy edited: policy',
		before: BASE,
		edit: {
			policy: '{ "schema": 1, "bounds": { "load.budget": { "max": 9 } }, "settings": {} }\n',
		},
		changed: ['policy'],
	},
	{ name: 'the policy removed: policy', before: BASE, edit: { policy: null }, changed: ['policy'] },
	{
		name: 'a policy setting added: policy',
		before: BASE,
		edit: {
			policy:
				'{ "schema": 1, "bounds": { "load.budget": { "max": 8 } }, "settings": { "hotFileOwners": { "src/**": { "owner": "x" } } } }\n',
		},
		changed: ['policy'],
	},
	{
		name: 'a package.json without dialecte added: none',
		before: { ...BASE, packageJson: null },
		edit: { packageJson: '{ "name": "x" }\n' },
		changed: [],
	},
	{
		name: 'the keys of every parsed home in another order: none',
		before: BASE,
		edit: {
			personal: 'load:\n  budget: 4\neditor: zed\nschema: 1\n',
			project: 'namespace: Core\nbaseBranch: main\nschema: 1\n',
			packageJson:
				'{ "dialecte": { "entry": "a", "baseBranch": "main" }, "version": "1.0.0", "name": "x" }\n',
			policy: '{ "settings": {}, "bounds": { "load.budget": { "max": 8 } }, "schema": 1 }\n',
		},
		changed: [],
	},
]

describe(
	'settingsPinOf: each hash changed by its own source',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$name', ({ before, edit, changed }) => {
			const workspace = workspaceOf(before)
			const first = hashesOf(pinOrThrownOf(workspace.root))
			writeSettings({ workspace, files: edit })

			const second = hashesOf(pinOrThrownOf(workspace.root))

			expect({
				pinned: first !== undefined && second !== undefined,
				changed: Object.keys(first ?? {}).filter((key) => first?.[key] !== second?.[key]),
			}).toEqual({ pinned: true, changed })
		})
	},
)

/** A refused case: the files written and what the refusal names. */
type RefusedRow = { name: string; files: Files; named: (workspace: SettingsWorkspace) => string }

const REFUSED_ROWS: RefusedRow[] = [
	{
		name: 'a personal value outside its policy bound',
		files: {
			personal: 'schema: 1\nload:\n  budget: 12\n',
			policy: '{ "schema": 1, "bounds": { "load.budget": { "max": 8 } } }\n',
		},
		named: (workspace) => `${workspace.personalFile}:2: load.budget: `,
	},
	{
		name: 'a policy file that is no JSON',
		files: { policy: '{ "schema": 1,\n' },
		named: (workspace) => workspace.policyFile,
	},
	{
		name: 'a .dialecterc that is no YAML',
		files: { project: 'schema: 1\ngate: [\n' },
		named: (workspace) => workspace.projectFile,
	},
	{
		name: 'a package.json that is no JSON',
		files: { packageJson: '{ "dialecte": \n' },
		named: () => 'package.json',
	},
]

/** A settings file that does not read (a folder stands at its place) and what the refusal names. */
const UNREADABLE_ROWS: { name: string; folderAt: keyof Files; named: string }[] = [
	{ name: 'a config.yml that does not read', folderAt: 'personal', named: 'config.yml' },
	{ name: 'a dialecte.json that does not read', folderAt: 'dialecteJson', named: 'dialecte.json' },
	{ name: 'a package.json that does not read', folderAt: 'packageJson', named: 'package.json' },
]

describe('settingsPinOf: refused settings', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(REFUSED_ROWS)('$name -> the refusal, naming it', ({ files, named }) => {
		const workspace = workspaceOf(files)

		expect(pinOrThrownOf(workspace.root)).toStrictEqual({
			refused: expect.stringContaining(named(workspace)),
		})
	})

	it('two refused files -> the refusal, naming both', () => {
		const workspace = workspaceOf({
			project: 'schema: 1\ngate: [\n',
			personal: 'schema: 1\nload:\n  budget: 0\n',
		})

		const read = pinOrThrownOf(workspace.root)

		expect(read).toStrictEqual({ refused: expect.stringContaining(workspace.projectFile) })
		expect(read).toStrictEqual({ refused: expect.stringContaining(workspace.personalFile) })
	})

	it.each(UNREADABLE_ROWS)('$name -> the refusal, naming it', ({ folderAt, named }) => {
		const workspace = workspaceOf({})
		mkdirSync(placesOf(workspace)[folderAt], { recursive: true })

		expect(pinOrThrownOf(workspace.root)).toStrictEqual({
			refused: expect.stringContaining(named),
		})
	})
})

const PINNED = {
	repository: { code: HASH, profiles: HASH, policy: null },
	personal: { personal: HASH },
}

describe(
	'settingsPinOf: old homes are never refused',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('package.json dialecte holding settings and a personal key -> pinned', () => {
			const workspace = workspaceOf({
				packageJson: '{ "dialecte": { "gate": [], "risk": {}, "tdd": {}, "editor": "zed" } }\n',
			})

			expect(pinOrThrownOf(workspace.root)).toStrictEqual(PINNED)
		})

		it('a dialecte.json that is no JSON -> pinned, its text hashed', () => {
			const workspace = workspaceOf({ dialecteJson: 'not json' })

			expect(pinOrThrownOf(workspace.root)).toStrictEqual({
				...PINNED,
				repository: {
					...PINNED.repository,
					code: hashOf({ packageJson: null, dialecteJson: 'not json', dialecterc: {} }),
				},
			})
		})

		it('git settings keys and a forbidden-words file in the home -> the pin of the same home without them', () => {
			const workspace = workspaceOf({})
			const configFolder = join(workspace.home, '.config', 'dialecte')
			const gitConfig = join(temporaryFolder('dialecte-git-config-'), '.gitconfig')
			const plain = `[include]\n\tpath = ${SUITE_GIT_CONFIG_FILE}\n`
			mkdirSync(configFolder, { recursive: true })
			writeFileSync(join(configFolder, 'config.yml'), 'schema: 1\neditor: zed\n')
			writeFileSync(gitConfig, plain)
			vi.stubEnv('GIT_CONFIG_GLOBAL', gitConfig)
			vi.stubEnv('XDG_CONFIG_HOME', undefined)
			const without = pinOrThrownOf(workspace.root)
			writeFileSync(gitConfig, `${plain}[dialecte]\n\tconsumerNames = someapp\n\teditor = vim\n`)
			writeFileSync(join(configFolder, 'forbidden-words'), 'someword\n')

			const withOldHomes = pinOrThrownOf(workspace.root)

			expect(withOldHomes).toStrictEqual({
				...PINNED,
				personal: { personal: hashOf({ editor: 'zed' }) },
			})
			expect(withOldHomes).toStrictEqual(without)
		})
	},
)
