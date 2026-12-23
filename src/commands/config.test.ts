/** `dialecte config list|get|set|check` through `runConfig`, on scratch repositories and temporary config folders. */
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { HOST_PLATFORM, WORKSPACE_REPO_KEY } from '../../test/config-workspace.constants.ts'
import { createConfigWorkspace } from '../../test/config-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { GIT_KEY_NOTE } from '../lib/config/find-old-homes.constants.ts'
import { personalConfigFileOf } from '../lib/config/personal-config-file-of.ts'
import { comparablePathOf } from '../lib/config/repo-key-of.ts'
import { CONFIG_USAGE_LINES } from './__tests__/config-call.constants.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

import type { ConfigWorkspace } from '../../test/config-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { RunConfigParams } from './config.types.ts'

/** `.dialecterc`: baseBranch on line 3, gate on line 4. */
const PROJECT = '# project\nschema: 1\nbaseBranch: main\ngate:\n  fast: [check]\n'

/** config.yml: editor on line 3, load on line 4, the repository's entry on line 7 (its editor on line 8). */
const PERSONAL =
	'# personal\nschema: 1\neditor: code\nload:\n  budget: 10\nrepos:\n  github.com/example/repo:\n    editor: zed\n'

const ANY_TEXT = expect.stringMatching(/\S/)

/** What `runConfig` is called with on `workspace`: on the host platform unless the case says another machine. */
function callOf(params: {
	workspace: ConfigWorkspace
	argv: string[]
	environment?: Readonly<Record<string, string | undefined>>
	platform?: NodeJS.Platform
	/** The folder the command runs from (the repository root by default). */
	cwd?: string
}): RunConfigParams {
	const { workspace } = params
	return {
		cwd: params.cwd ?? workspace.root,
		argv: params.argv,
		environment: params.environment ?? workspace.environment,
		platform: params.platform ?? HOST_PLATFORM,
		home: workspace.home,
	}
}

/** The exit code and the printed lines of an answer. */
function answerOf(result: CommandResult): { exitCode: number; lines: string[] } {
	return { exitCode: result.exitCode, lines: result.output.split('\n') }
}

/** The exit code and the JSON an answer printed. */
function jsonAnswerOf(result: CommandResult): { exitCode: number; json: unknown } {
	return { exitCode: result.exitCode, json: JSON.parse(result.output) }
}

/** A wrong-layer key, a package.json setting, an unmigrated git key and a migrated one at once. */
const MIXED: Parameters<typeof createConfigWorkspace>[0] = {
	project: 'schema: 1\nbaseBranch: main\neditor: zed\n',
	personal: 'schema: 1\neditor: zed\n',
	packageJson: '{\n  "name": "x",\n  "dialecte": {\n    "gate": {}\n  }\n}\n',
	gitConfig: { 'dialecte.editor': 'zed', 'dialecte.consumerNames': 'acme' },
}

/** A pattern matching one line that starts with `prefix` and carries a non-blank problem after it. */
function lineWithProblem(prefix: string): RegExp {
	return new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\S`)
}

describe('config list', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('no file anywhere → one line naming both files, exit 0', () => {
		const workspace = createConfigWorkspace()

		expect(answerOf(runConfig(callOf({ workspace, argv: ['list'] })))).toEqual({
			exitCode: 0,
			lines: [`no settings (project ${workspace.projectFile}, personal ${workspace.personalFile})`],
		})
	})

	it('files present with no value and no finding → the same no settings line, exit 0 (D20)', () => {
		const workspace = createConfigWorkspace({ project: 'schema: 1\n' })

		expect(answerOf(runConfig(callOf({ workspace, argv: ['list'] })))).toEqual({
			exitCode: 0,
			lines: [`no settings (project ${workspace.projectFile}, personal ${workspace.personalFile})`],
		})
	})

	it('both files → one line per value in registry order, the source file:line, the repos entry beating the top level', () => {
		const workspace = createConfigWorkspace({ project: PROJECT, personal: PERSONAL })
		const { projectFile, personalFile } = workspace

		expect(answerOf(runConfig(callOf({ workspace, argv: ['list'] })))).toEqual({
			exitCode: 0,
			lines: [
				`baseBranch  "main"  ${projectFile}:3`,
				`gate  {"fast":["check"]}  ${projectFile}:4`,
				`editor  "zed"  ${personalFile}:8 (repos ${WORKSPACE_REPO_KEY})`,
				`load  {"budget":10}  ${personalFile}:4`,
			],
		})
	})

	it('the personal file under the home folder of macOS, no XDG variable → read from there', () => {
		const workspace = createConfigWorkspace()
		const folder = join(workspace.home, '.config', 'dialecte')
		mkdirSync(folder, { recursive: true })
		writeFileSync(join(folder, 'config.yml'), 'schema: 1\neditor: code\n')

		expect(
			answerOf(
				runConfig(callOf({ workspace, argv: ['list'], environment: {}, platform: 'darwin' })),
			),
		).toEqual({
			exitCode: 0,
			lines: [
				`editor  "code"  ${personalConfigFileOf({ environment: {}, platform: 'darwin', home: workspace.home })}:2`,
			],
		})
	})

	it('a personal key in .dialecterc → the valid values, then the finding as a "!" line, exit 0', () => {
		const workspace = createConfigWorkspace({
			project: 'schema: 1\nbaseBranch: main\neditor: zed\n',
		})

		expect(answerOf(runConfig(callOf({ workspace, argv: ['list'] })))).toEqual({
			exitCode: 0,
			lines: [
				`baseBranch  "main"  ${workspace.projectFile}:2`,
				expect.stringMatching(lineWithProblem(`! ${workspace.projectFile}:3: editor: `)),
			],
		})
	})

	it('a package.json "dialecte" setting → its refusal as a "!" line, exit 0', () => {
		const workspace = createConfigWorkspace({
			packageJson: '{\n  "name": "x",\n  "dialecte": {\n    "gate": {}\n  }\n}\n',
		})

		expect(answerOf(runConfig(callOf({ workspace, argv: ['list'] })))).toEqual({
			exitCode: 0,
			lines: [
				expect.stringMatching(lineWithProblem(`! ${workspace.packageJsonFile}:4: dialecte.gate: `)),
			],
		})
	})

	it('a git key config.yml already holds → its note as a "!" line after the values', () => {
		const workspace = createConfigWorkspace({
			personal: 'schema: 1\neditor: zed\n',
			gitConfig: { 'dialecte.editor': 'zed' },
		})

		expect(answerOf(runConfig(callOf({ workspace, argv: ['list'] })))).toEqual({
			exitCode: 0,
			lines: [
				`editor  "zed"  ${workspace.personalFile}:2`,
				`! ${GIT_KEY_NOTE.replaceAll('{gitKey}', 'dialecte.editor')}`,
			],
		})
	})

	it('every kind of line in one run: findings, project old homes, personal old homes, then notes (S1)', () => {
		const workspace = createConfigWorkspace(MIXED)
		const { projectFile, packageJsonFile, personalFile } = workspace

		expect(answerOf(runConfig(callOf({ workspace, argv: ['list'] })))).toEqual({
			exitCode: 0,
			lines: [
				`baseBranch  "main"  ${projectFile}:2`,
				`editor  "zed"  ${personalFile}:2`,
				expect.stringMatching(lineWithProblem(`! ${projectFile}:3: editor: `)),
				expect.stringMatching(lineWithProblem(`! ${packageJsonFile}:4: dialecte.gate: `)),
				expect.stringMatching(lineWithProblem('! git config:0: dialecte.consumerNames: ')),
				`! ${GIT_KEY_NOTE.replaceAll('{gitKey}', 'dialecte.editor')}`,
			],
		})
	})

	it('--json with both files → the object with each source as its structured object (D19)', () => {
		const workspace = createConfigWorkspace({ project: PROJECT, personal: PERSONAL })
		const { projectFile, personalFile } = workspace

		expect(jsonAnswerOf(runConfig(callOf({ workspace, argv: ['list', '--json'] })))).toEqual({
			exitCode: 0,
			json: {
				schema: 1,
				projectFile,
				personalFile,
				repo: { key: WORKSPACE_REPO_KEY, from: 'remote' },
				values: [
					{
						key: 'baseBranch',
						value: 'main',
						source: { kind: 'project', file: projectFile, line: 3 },
					},
					{
						key: 'gate',
						value: { fast: ['check'] },
						source: { kind: 'project', file: projectFile, line: 4 },
					},
					{
						key: 'editor',
						value: 'zed',
						source: {
							kind: 'repo',
							file: personalFile,
							line: 8,
							repo: WORKSPACE_REPO_KEY,
						},
					},
					{
						key: 'load',
						value: { budget: 10 },
						source: { kind: 'personal', file: personalFile, line: 4 },
					},
				],
				findings: [],
				notes: [],
			},
		})
	})

	it('--json with no file anywhere → values empty', () => {
		const workspace = createConfigWorkspace()

		expect(jsonAnswerOf(runConfig(callOf({ workspace, argv: ['list', '--json'] })))).toEqual({
			exitCode: 0,
			json: {
				schema: 1,
				projectFile: workspace.projectFile,
				personalFile: workspace.personalFile,
				repo: { key: WORKSPACE_REPO_KEY, from: 'remote' },
				values: [],
				findings: [],
				notes: [],
			},
		})
	})

	it('--json without a remote → the repository key is its real path', () => {
		const workspace = createConfigWorkspace({ origin: null })

		expect(jsonAnswerOf(runConfig(callOf({ workspace, argv: ['list', '--json'] })))).toEqual({
			exitCode: 0,
			json: expect.objectContaining({
				repo: {
					key: comparablePathOf({ path: realpathSync(workspace.root), platform: HOST_PLATFORM }),
					from: 'path',
				},
			}),
		})
	})

	it('--json with a refused key and a note → the finding with refused true, the note text', () => {
		const workspace = createConfigWorkspace({
			project: 'schema: 1\neditor: zed\n',
			personal: 'schema: 1\neditor: zed\n',
			gitConfig: { 'dialecte.editor': 'zed' },
		})

		expect(jsonAnswerOf(runConfig(callOf({ workspace, argv: ['list', '--json'] })))).toEqual({
			exitCode: 0,
			json: expect.objectContaining({
				values: [
					{
						key: 'editor',
						value: 'zed',
						source: { kind: 'personal', file: workspace.personalFile, line: 2 },
					},
				],
				findings: [
					{ file: workspace.projectFile, line: 2, key: 'editor', problem: ANY_TEXT, refused: true },
				],
				notes: [GIT_KEY_NOTE.replaceAll('{gitKey}', 'dialecte.editor')],
			}),
		})
	})
})

describe('config get', { timeout: STORE_CASE_TIMEOUT }, () => {
	const CASES: {
		name: string
		argv: string[]
		exitCode: number
		line: (workspace: ConfigWorkspace) => string
	}[] = [
		{
			name: 'a top-level key → its value and source',
			argv: ['get', 'baseBranch'],
			exitCode: 0,
			line: (workspace) => `baseBranch  "main"  ${workspace.projectFile}:3`,
		},
		{
			name: 'a key path into a list → that value, the top-level key source',
			argv: ['get', 'gate.fast'],
			exitCode: 0,
			line: (workspace) => `gate.fast  ["check"]  ${workspace.projectFile}:4`,
		},
		{
			name: 'a key path into a personal mapping',
			argv: ['get', 'load.budget'],
			exitCode: 0,
			line: (workspace) => `load.budget  10  ${workspace.personalFile}:4`,
		},
		{
			name: 'a key the repos entry sets → the repos source',
			argv: ['get', 'editor'],
			exitCode: 0,
			line: (workspace) =>
				`editor  "zed"  ${workspace.personalFile}:8 (repos ${WORKSPACE_REPO_KEY})`,
		},
		{
			name: 'a key path whose parent is set but not the leaf → not set, exit 1',
			argv: ['get', 'gate.full'],
			exitCode: 1,
			line: () => 'gate.full: not set',
		},
		{
			name: 'a registry key with no value → not set, exit 1',
			argv: ['get', 'profile'],
			exitCode: 1,
			line: () => 'profile: not set',
		},
		{
			name: 'an unknown key → exit 2 naming it',
			argv: ['get', 'nope'],
			exitCode: 2,
			line: () => "config: unknown key 'nope'",
		},
		{
			name: 'an unknown key path → exit 2 naming it as given',
			argv: ['get', 'nope.deeper'],
			exitCode: 2,
			line: () => "config: unknown key 'nope.deeper'",
		},
	]

	it.each(CASES)('$name', ({ argv, exitCode, line }) => {
		const workspace = createConfigWorkspace({ project: PROJECT, personal: PERSONAL })

		expect(answerOf(runConfig(callOf({ workspace, argv })))).toEqual({
			exitCode,
			lines: [line(workspace)],
		})
	})

	it('a key whose personal value is refused → not set, then the finding as a "!" line, exit 1 (D21)', () => {
		const workspace = createConfigWorkspace({ personal: 'schema: 1\neditor: 3\n' })

		expect(answerOf(runConfig(callOf({ workspace, argv: ['get', 'editor'] })))).toEqual({
			exitCode: 1,
			lines: [
				'editor: not set',
				expect.stringMatching(lineWithProblem(`! ${workspace.personalFile}:2: editor: `)),
			],
		})
	})

	it('a key of a config.yml with schema 2 → not set, then the schema line', () => {
		const workspace = createConfigWorkspace({ personal: 'schema: 2\neditor: zed\n' })

		expect(answerOf(runConfig(callOf({ workspace, argv: ['get', 'editor'] })))).toEqual({
			exitCode: 1,
			lines: [
				'editor: not set',
				expect.stringMatching(lineWithProblem(`! ${workspace.personalFile}:1: schema: `)),
			],
		})
	})

	it('--json of a key of a config.yml with schema 2 → the schema finding too', () => {
		const workspace = createConfigWorkspace({ personal: 'schema: 2\neditor: zed\n' })

		expect(
			jsonAnswerOf(runConfig(callOf({ workspace, argv: ['get', 'editor', '--json'] }))),
		).toEqual({
			exitCode: 1,
			json: {
				schema: 1,
				key: 'editor',
				value: null,
				source: null,
				findings: [
					{
						file: workspace.personalFile,
						line: 1,
						key: 'schema',
						problem: ANY_TEXT,
						refused: true,
					},
				],
			},
		})
	})

	it('a personal key whose git key is unmigrated → not set, then its refusal line', () => {
		const workspace = createConfigWorkspace({ gitConfig: { 'dialecte.editor': 'zed' } })

		expect(answerOf(runConfig(callOf({ workspace, argv: ['get', 'editor'] })))).toEqual({
			exitCode: 1,
			lines: [
				'editor: not set',
				expect.stringMatching(lineWithProblem('! git config:0: dialecte.editor: ')),
			],
		})
	})

	it('forbiddenWords with an unmigrated forbidden-words file → not set, then its refusal line', () => {
		const workspace = createConfigWorkspace({ forbiddenWords: 'alpha\n' })

		expect(answerOf(runConfig(callOf({ workspace, argv: ['get', 'forbiddenWords'] })))).toEqual({
			exitCode: 1,
			lines: [
				'forbiddenWords: not set',
				expect.stringMatching(
					lineWithProblem(`! ${workspace.forbiddenWordsFile}:1: forbidden-words: `),
				),
			],
		})
	})

	it('--json of a key not set → exit 1, value and source null, no finding (D24)', () => {
		const workspace = createConfigWorkspace()

		expect(
			jsonAnswerOf(runConfig(callOf({ workspace, argv: ['get', 'editor', '--json'] }))),
		).toEqual({
			exitCode: 1,
			json: { schema: 1, key: 'editor', value: null, source: null, findings: [] },
		})
	})

	it('--json of a key whose value is refused → the same, with its finding (D24)', () => {
		const workspace = createConfigWorkspace({ personal: 'schema: 1\neditor: 3\n' })

		expect(
			jsonAnswerOf(runConfig(callOf({ workspace, argv: ['get', 'editor', '--json'] }))),
		).toEqual({
			exitCode: 1,
			json: {
				schema: 1,
				key: 'editor',
				value: null,
				source: null,
				findings: [
					{
						file: workspace.personalFile,
						line: 2,
						key: 'editor',
						problem: ANY_TEXT,
						refused: true,
					},
				],
			},
		})
	})

	it('--json → the key as given, the value and the source', () => {
		const workspace = createConfigWorkspace({ project: PROJECT, personal: PERSONAL })

		expect(
			jsonAnswerOf(runConfig(callOf({ workspace, argv: ['get', 'gate.fast', '--json'] }))),
		).toEqual({
			exitCode: 0,
			json: {
				schema: 1,
				key: 'gate.fast',
				value: ['check'],
				source: { kind: 'project', file: workspace.projectFile, line: 4 },
			},
		})
	})
})

describe('config check', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('no finding → one ok line naming both files, exit 0', () => {
		const workspace = createConfigWorkspace({ project: PROJECT, personal: PERSONAL })

		expect(answerOf(runConfig(callOf({ workspace, argv: ['check'] })))).toEqual({
			exitCode: 0,
			lines: [`config check: ok (${workspace.projectFile}, ${workspace.personalFile})`],
		})
	})

	it('no file anywhere → ok too', () => {
		const workspace = createConfigWorkspace()

		expect(answerOf(runConfig(callOf({ workspace, argv: ['check'] })))).toEqual({
			exitCode: 0,
			lines: [`config check: ok (${workspace.projectFile}, ${workspace.personalFile})`],
		})
	})

	const FINDINGS: {
		name: string
		workspace: Parameters<typeof createConfigWorkspace>[0]
		file: (workspace: ConfigWorkspace) => string
		line: number
		key: string
	}[] = [
		{
			name: 'a personal key in .dialecterc',
			workspace: { project: 'schema: 1\nbaseBranch: main\neditor: zed\n' },
			file: (workspace) => workspace.projectFile,
			line: 3,
			key: 'editor',
		},
		{
			name: 'an unknown key',
			workspace: { project: 'schema: 1\nzzz: 1\n' },
			file: (workspace) => workspace.projectFile,
			line: 2,
			key: 'zzz',
		},
		{
			name: 'a project key in config.yml',
			workspace: { personal: 'schema: 1\nbaseBranch: main\n' },
			file: (workspace) => workspace.personalFile,
			line: 2,
			key: 'baseBranch',
		},
		{
			name: 'a package.json "dialecte" setting',
			workspace: { packageJson: '{\n  "name": "x",\n  "dialecte": {\n    "gate": {}\n  }\n}\n' },
			file: (workspace) => workspace.packageJsonFile,
			line: 4,
			key: 'dialecte.gate',
		},
		{
			name: 'a dialecte.json',
			workspace: { dialecteJson: '{}\n' },
			file: (workspace) => workspace.dialecteJsonFile,
			line: 1,
			key: 'dialecte.json',
		},
		{
			name: 'an unmigrated git key',
			workspace: { gitConfig: { 'dialecte.editor': 'zed' } },
			file: () => 'git config',
			line: 0,
			key: 'dialecte.editor',
		},
	]

	it.each(FINDINGS)(
		'$name → one ✗ line file:line: key: problem, exit 1',
		({ workspace: params, file, line, key }) => {
			const workspace = createConfigWorkspace(params)

			expect(answerOf(runConfig(callOf({ workspace, argv: ['check'] })))).toEqual({
				exitCode: 1,
				lines: [expect.stringMatching(lineWithProblem(`✗ ${file(workspace)}:${line}: ${key}: `))],
			})
		},
	)

	it('a git key config.yml already holds → ok, then its note, exit 0', () => {
		const workspace = createConfigWorkspace({
			personal: 'schema: 1\neditor: zed\n',
			gitConfig: { 'dialecte.editor': 'zed' },
		})

		expect(answerOf(runConfig(callOf({ workspace, argv: ['check'] })))).toEqual({
			exitCode: 0,
			lines: [
				`config check: ok (${workspace.projectFile}, ${workspace.personalFile})`,
				`! ${GIT_KEY_NOTE.replaceAll('{gitKey}', 'dialecte.editor')}`,
			],
		})
	})

	it('every kind of finding in one run: each ✗ line in order, then the notes, exit 1 (S1)', () => {
		const workspace = createConfigWorkspace(MIXED)
		const { projectFile, packageJsonFile } = workspace

		expect(answerOf(runConfig(callOf({ workspace, argv: ['check'] })))).toEqual({
			exitCode: 1,
			lines: [
				expect.stringMatching(lineWithProblem(`✗ ${projectFile}:3: editor: `)),
				expect.stringMatching(lineWithProblem(`✗ ${packageJsonFile}:4: dialecte.gate: `)),
				expect.stringMatching(lineWithProblem('✗ git config:0: dialecte.consumerNames: ')),
				`! ${GIT_KEY_NOTE.replaceAll('{gitKey}', 'dialecte.editor')}`,
			],
		})
	})

	it('--json with no finding → ok true', () => {
		const workspace = createConfigWorkspace({ project: PROJECT })

		expect(jsonAnswerOf(runConfig(callOf({ workspace, argv: ['check', '--json'] })))).toEqual({
			exitCode: 0,
			json: { schema: 1, ok: true, findings: [], notes: [] },
		})
	})

	it('--json with a refused key and an unknown key → ok false, each finding with its refused flag, exit 1', () => {
		const workspace = createConfigWorkspace({ project: 'schema: 1\neditor: zed\nzzz: 1\n' })

		expect(jsonAnswerOf(runConfig(callOf({ workspace, argv: ['check', '--json'] })))).toEqual({
			exitCode: 1,
			json: {
				schema: 1,
				ok: false,
				findings: [
					{ file: workspace.projectFile, line: 2, key: 'editor', problem: ANY_TEXT, refused: true },
					{ file: workspace.projectFile, line: 3, key: 'zzz', problem: ANY_TEXT, refused: false },
				],
				notes: [],
			},
		})
	})
})

describe('config usage', { timeout: STORE_CASE_TIMEOUT }, () => {
	const CASES: { name: string; argv: string[] }[] = [
		{ name: 'no verb', argv: [] },
		{ name: 'an unknown verb', argv: ['frobnicate'] },
		{ name: 'get without a key', argv: ['get'] },
		{ name: 'set without a value', argv: ['set', 'editor'] },
		{ name: 'an unknown option', argv: ['list', '--bogus'] },
	]

	it.each(CASES)('$name → exit 2 with the usage lines', ({ argv }) => {
		const workspace = createConfigWorkspace({ project: PROJECT })

		expect(answerOf(runConfig(callOf({ workspace, argv })))).toEqual({
			exitCode: 2,
			lines: [...CONFIG_USAGE_LINES],
		})
	})
})
