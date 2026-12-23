/** `dialecte config set` refuses, exit 2, with one line and nothing written: its words, its key, its checkout, its local file. */
import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { CONFIG_USAGE_LINES } from './__tests__/config-call.constants.ts'
import { callOf, createSetWorkspace } from './__tests__/config-call.ts'
import { GIT_UNREADABLE_PATTERN, LOCAL_FILE_NAME } from './__tests__/config-set-call.constants.ts'
import {
	fixFirstOf,
	realPathOf,
	otherFilesOf,
	setAnswerOf,
	textOrAbsent,
	writtenLineOf,
} from './__tests__/config-set-call.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from '../lib/config/__tests__/settings-workspace.types.ts'

/** The text of the files `set` could write: the local file, config.yml, `.dialecterc`, the policy file (null if absent). */
function filesOf(workspace: SettingsWorkspace): (string | null)[] {
	return [textOrAbsent(workspace.localFile), ...otherFilesOf(workspace)]
}

describe('config set, the words and flags', { timeout: STORE_CASE_TIMEOUT }, () => {
	const CASES: { name: string; argv: string[] }[] = [
		{ name: '--project', argv: ['set', 'editor', 'zed', '--project'] },
		{ name: '--personal', argv: ['set', 'editor', 'zed', '--personal'] },
		{ name: '--repo', argv: ['set', 'editor', 'zed', '--repo'] },
		{ name: '--json', argv: ['set', 'editor', 'zed', '--json'] },
	]

	it.each(CASES)(
		'$name is no flag of set → exit 2, the usage lines, nothing written',
		({ argv }) => {
			const workspace = createSetWorkspace()

			expect({
				answer: setAnswerOf(runConfig(callOf({ workspace, argv }))),
				files: filesOf(workspace),
			}).toEqual({
				answer: { exitCode: 2, lines: [...CONFIG_USAGE_LINES] },
				files: [null, null, null, null],
			})
		},
	)
})

describe('config set, the key', { timeout: STORE_CASE_TIMEOUT }, () => {
	const CASES: {
		name: string
		key: string
		value: string
		line: (workspace: SettingsWorkspace) => string
	}[] = [
		{
			name: 'a project key',
			key: 'baseBranch',
			value: 'develop',
			line: (workspace) =>
				`config set: baseBranch is not kept in .dialecterc.local: a project key lives in ${realPathOf(workspace.projectFile)}, committed with the code; nothing written`,
		},
		{
			name: 'a policy key',
			key: 'hotFileOwners',
			value: '{"a/**":{"owner":"x"}}',
			line: (workspace) =>
				`config set: hotFileOwners is not kept in .dialecterc.local: a policy key lives in the policy file ${realPathOf(workspace.policyFile)}; nothing written`,
		},
		{
			name: 'a personal key of the top level or a repos: entry',
			key: 'forbiddenWords',
			value: '["a"]',
			line: (workspace) =>
				`config set: forbiddenWords is not kept in .dialecterc.local: it lives in the personal config.yml ${realPathOf(workspace.personalFile)}, its top level or its repos: entry, never in a checkout; nothing written`,
		},
		{
			name: 'the other personal key of the top level or a repos: entry',
			key: 'consumerNames',
			value: '["a"]',
			line: (workspace) =>
				`config set: consumerNames is not kept in .dialecterc.local: it lives in the personal config.yml ${realPathOf(workspace.personalFile)}, its top level or its repos: entry, never in a checkout; nothing written`,
		},
		{
			name: 'a personal key of the top level only',
			key: 'corpora',
			value: '{}',
			line: (workspace) =>
				`config set: corpora is not kept in .dialecterc.local: it lives in the top level of the personal config.yml ${realPathOf(workspace.personalFile)}, never in a checkout; nothing written`,
		},
	]

	it.each(CASES)(
		'$name is not kept in the local file → the line naming its file, exit 2, nothing written',
		({ key, value, line }) => {
			const workspace = createSetWorkspace()

			expect({
				answer: setAnswerOf(runConfig(callOf({ workspace, argv: ['set', key, value] }))),
				files: filesOf(workspace),
			}).toEqual({
				answer: { exitCode: 2, lines: [line(workspace)] },
				files: [null, null, null, null],
			})
		},
	)

	it.each([{ key: 'nope' }, { key: 'nope.deeper' }])(
		'the unknown key $key → exit 2, the unknown-key line naming the key, nothing written',
		({ key }) => {
			const workspace = createSetWorkspace()

			expect({
				answer: setAnswerOf(runConfig(callOf({ workspace, argv: ['set', key, 'x'] }))),
				files: filesOf(workspace),
			}).toEqual({
				answer: { exitCode: 2, lines: [`config: unknown key '${key}'`] },
				files: [null, null, null, null],
			})
		},
	)
})

describe('config set, a local file it cannot use', { timeout: STORE_CASE_TIMEOUT }, () => {
	const UNUSABLE: { name: string; local: string }[] = [
		{ name: 'schema 2', local: 'schema: 2\neditor: code\n' },
		{ name: 'a text that is not a mapping', local: '- a\n- b\n' },
		{ name: 'a YAML error', local: 'editor: [unclosed\n' },
	]

	it.each(UNUSABLE)(
		'$name → exit 2, the fix-first line naming the file, its bytes unchanged',
		({ local }) => {
			const workspace = createSetWorkspace({ local })

			const answer = setAnswerOf(
				runConfig(callOf({ workspace, argv: ['set', 'load.budget', '3'] })),
			)

			expect({
				exitCode: answer.exitCode,
				lineCount: answer.lines.length,
				refusal: fixFirstOf(answer.lines[0] ?? ''),
				file: textOrAbsent(workspace.localFile),
			}).toEqual({
				exitCode: 2,
				lineCount: 1,
				refusal: { file: realPathOf(workspace.localFile), numbered: true },
				file: local,
			})
		},
	)

	it('a refusal on another key of the file → the value is written, that key stays as it is', () => {
		const workspace = createSetWorkspace({ local: 'schema: 1\neditor: 5\n' })

		expect({
			answer: setAnswerOf(runConfig(callOf({ workspace, argv: ['set', 'load.budget', '3'] }))),
			file: textOrAbsent(workspace.localFile),
		}).toEqual({
			answer: {
				exitCode: 0,
				lines: [writtenLineOf({ key: 'load.budget', file: workspace.localFile })],
			},
			file: 'schema: 1\neditor: 5\nload:\n  budget: 3\n',
		})
	})
})

describe('config set, no checkout to write in', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('outside any repository → the no-repository line, exit 2, nothing created', () => {
		const workspace = createSetWorkspace({ ignored: false })
		const outside = temporaryFolder('dialecte-no-repository-')

		const answer = setAnswerOf(
			runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'], cwd: outside })),
		)

		expect({ answer, created: readdirSync(outside) }).toEqual({
			answer: {
				exitCode: 2,
				lines: [
					'config set: no git repository here: .dialecterc.local sits at the top of a checkout; nothing written',
				],
			},
			created: [],
		})
	})

	it('a repository whose git folder is separate → the no-local-file line, exit 2, nothing created', () => {
		const workspace = createSetWorkspace({ ignored: false })
		const checkout = temporaryFolder('dialecte-separate-checkout-')
		const gitFolder = join(temporaryFolder('dialecte-separate-git-'), 'git-folder')
		// dialecte-allow raw-git-repository: a repository whose git folder is elsewhere, which no scratch helper makes
		git({ root: checkout, args: ['init', '-q', '--separate-git-dir', gitFolder, checkout] })

		const answer = setAnswerOf(
			runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'], cwd: checkout })),
		)

		expect({
			answer,
			inCheckout: existsSync(join(checkout, LOCAL_FILE_NAME)),
			inGitFolder: existsSync(join(gitFolder, LOCAL_FILE_NAME)),
		}).toEqual({
			answer: {
				exitCode: 2,
				lines: [
					'config set: this repository keeps no .dialecterc.local (its git folder is not a .git folder at the top of a checkout); nothing written',
				],
			},
			inCheckout: false,
			inGitFolder: false,
		})
	})

	it('a .git file naming a missing folder → the git-cannot-read line with a reason, exit 2, nothing created', () => {
		const workspace = createSetWorkspace({ ignored: false })
		const broken = temporaryFolder('dialecte-broken-git-')
		writeFileSync(join(broken, '.git'), `gitdir: ${join(broken, 'missing-git-folder')}\n`)

		const answer = setAnswerOf(
			runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'], cwd: broken })),
		)

		expect({
			exitCode: answer.exitCode,
			lines: answer.lines.map((line) => GIT_UNREADABLE_PATTERN.test(line)),
			created: readdirSync(broken).filter((name) => name !== '.git'),
		}).toEqual({ exitCode: 2, lines: [true], created: [] })
	})
})
