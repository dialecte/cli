/** `dialecte config set` judges the value against the forbidden words (raw and decoded), fails closed on an unreadable list, and prints no value. */
import { WORKSPACE_REPO_KEY } from '../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createSetWorkspace } from './__tests__/config-call.ts'
import { otherFilesOf, realPathOf, textOrAbsent } from './__tests__/config-set-call.ts'
import {
	FORBIDDEN_WORD_LINE,
	LIST_UNREADABLE_PROBLEM_START,
	SECRET_WORD,
} from './__tests__/config-set-private-call.constants.ts'
import {
	capturedSetOf,
	leaksWord,
	listRefusalOf,
	localValueOf,
	writeUserList,
} from './__tests__/config-set-private-call.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from '../lib/config/__tests__/settings-workspace.types.ts'
import type { ListCase, UnreadableCase } from './__tests__/config-set-private-call.types.ts'

/** Any line number. */
function anyLine(): boolean {
	return true
}

/** Any problem: it starts as nothing. */
function anyProblem(): string {
	return ''
}

/** The problem of a user file the reader of the forbidden words cannot read. */
function readerProblem(file: string): string {
	return LIST_UNREADABLE_PROBLEM_START.replace('{file}', file)
}

const SECRET_LIST = `schema: 1\nforbiddenWords: [${SECRET_WORD}]\n`

/** A workspace holding the case's config.yml and user list. */
function workspaceOf(listCase: ListCase): SettingsWorkspace {
	const workspace = createSetWorkspace({ personal: listCase.personal })
	if (listCase.userList !== undefined) writeUserList({ workspace, text: listCase.userList })
	return workspace
}

const FORBIDDEN_CASES: ListCase[] = [
	{
		name: '(1) the word in a JSON field, the field itself not allowed → the forbidden-word line, not the check line',
		personal: SECRET_LIST,
		argv: ['set', 'load', `{"budget": "${SECRET_WORD}"}`],
		leakWords: [SECRET_WORD],
	},
	{
		name: '(3) the word spelled with a JSON escape in a text',
		personal: SECRET_LIST,
		argv: ['set', 'editor', '"\\u0071zvalueword"'],
		leakWords: [SECRET_WORD],
	},
	{
		name: '(4) the word spelled with a JSON escape in a list',
		personal: SECRET_LIST,
		argv: ['set', 'personProcesses', '["q\\u007avalueword"]'],
		leakWords: [SECRET_WORD],
	},
	{
		name: '(5) the word after an escaped line feed',
		personal: SECRET_LIST,
		argv: ['set', 'load', `{"k":"\\n${SECRET_WORD}"}`],
		leakWords: [SECRET_WORD],
	},
	{
		name: '(6) a number whose printed form is a word',
		personal: 'schema: 1\nforbiddenWords: ["1234"]\n',
		argv: ['set', 'load.budget', '1.234e3'],
		leakWords: ['1234', '1.234e3'],
	},
	{
		name: '(7) the word in the user file and the top level, this repository entry listing another word',
		personal: `${SECRET_LIST}repos:\n  ${WORKSPACE_REPO_KEY}:\n    forbiddenWords: [qzother12]\n`,
		userList: `${SECRET_WORD}\n`,
		argv: ['set', 'editor', SECRET_WORD],
		leakWords: [SECRET_WORD],
	},
]

const UNREADABLE_CASES: UnreadableCase[] = [
	{
		name: '(1) config.yml schema 2',
		personal: 'schema: 2\n',
		file: (workspace) => workspace.personalFile,
		lineFits: anyLine,
		problemStart: anyProblem,
		argv: ['set', 'editor', 'zed'],
		leakWords: [SECRET_WORD],
	},
	{
		name: '(2) forbiddenWords refused on its line',
		personal: 'schema: 1\nforbiddenWords: 5\n',
		file: (workspace) => workspace.personalFile,
		lineFits: (line) => line === 2,
		problemStart: anyProblem,
		argv: ['set', 'editor', 'zed'],
		leakWords: [SECRET_WORD],
	},
	{
		name: '(3) an unmigrated forbidden-words file',
		personal: 'schema: 1\n',
		userList: 'qzalpha1\n',
		file: (workspace) => workspace.forbiddenWordsFile,
		lineFits: anyLine,
		problemStart: anyProblem,
		argv: ['set', 'editor', 'zed'],
		leakWords: [SECRET_WORD],
	},
	{
		name: '(4) a forbidden-words file that is a folder',
		personal: 'schema: 1\n',
		userList: 'folder',
		file: (workspace) => workspace.forbiddenWordsFile,
		lineFits: (line) => line === 0,
		problemStart: anyProblem,
		argv: ['set', 'editor', 'zed'],
		leakWords: [SECRET_WORD],
	},
	{
		name: '(5) a list in config.yml and a folder at the user file',
		personal: 'schema: 1\nforbiddenWords: [qzother1]\n',
		userList: 'folder',
		file: (workspace) => workspace.forbiddenWordsFile,
		lineFits: (line) => line === 0,
		problemStart: readerProblem,
		argv: ['set', 'editor', 'zed'],
		leakWords: [SECRET_WORD],
	},
]

describe('config set, a value holding a forbidden word', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(FORBIDDEN_CASES)(
		'$name → the forbidden-word line, exit 2, nothing written',
		async (listCase) => {
			const workspace = workspaceOf(listCase)
			const others = otherFilesOf(workspace)

			const captured = await capturedSetOf({ workspace, argv: listCase.argv })

			expect({
				answer: captured.answer,
				file: textOrAbsent(workspace.localFile),
				others: otherFilesOf(workspace),
			}).toEqual({ answer: { exitCode: 2, lines: [FORBIDDEN_WORD_LINE] }, file: null, others })
		},
	)

	it('(2) the word inside a longer word → past the check, written', async () => {
		const workspace = workspaceOf({ name: '', personal: SECRET_LIST, argv: [], leakWords: [] })

		const captured = await capturedSetOf({ workspace, argv: ['set', 'editor', `${SECRET_WORD}y`] })

		expect({
			exitCode: captured.answer?.exitCode,
			value: localValueOf({ workspace, key: 'editor' }),
		}).toEqual({
			exitCode: 0,
			value: `${SECRET_WORD}y`,
		})
	})
})

describe(
	'config set, a forbidden list that cannot be read',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(UNREADABLE_CASES)(
			'$name → the cannot-be-read line naming the finding, exit 2, nothing written',
			async (listCase) => {
				const workspace = workspaceOf(listCase)
				const others = otherFilesOf(workspace)

				const captured = await capturedSetOf({ workspace, argv: listCase.argv })

				const refusal = listRefusalOf(captured.answer?.lines[0] ?? '')
				const file = realPathOf(listCase.file(workspace))
				const start = listCase.problemStart(file)
				expect({
					exitCode: captured.answer?.exitCode,
					lineCount: captured.answer?.lines.length,
					file: refusal?.file,
					lineFits: listCase.lineFits(refusal?.line ?? -1),
					problem:
						refusal?.problem.startsWith(start) === true &&
						/\S/.test(refusal.problem.slice(start.length)),
					written: textOrAbsent(workspace.localFile),
					others: otherFilesOf(workspace),
				}).toEqual({
					exitCode: 2,
					lineCount: 1,
					file,
					lineFits: true,
					problem: true,
					written: null,
					others,
				})
			},
		)
	},
)

describe(
	'config set, no forbidden-list refusal prints the value',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		const UNREADABLE_WITH_WORD = UNREADABLE_CASES.map((listCase) => ({
			...listCase,
			argv: ['set', 'editor', SECRET_WORD],
		}))

		it.each([...FORBIDDEN_CASES, ...UNREADABLE_WITH_WORD])(
			'$name → exit 2 and the word nowhere',
			async (listCase) => {
				const workspace = workspaceOf(listCase)

				const captured = await capturedSetOf({ workspace, argv: listCase.argv })

				expect({
					thrown: captured.thrown,
					exitCode: captured.answer?.exitCode,
					warnings: captured.warnings,
					stderr: captured.stderr,
					leak: listCase.leakWords.some((word) => leaksWord({ captured, word })),
				}).toEqual({ thrown: null, exitCode: 2, warnings: [], stderr: [], leak: false })
			},
		)
	},
)
