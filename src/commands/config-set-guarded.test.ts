/** `dialecte config set` refuses a local file that is a link or a folder, that git tracks, exposes or cannot judge. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { callOf, createSetWorkspace } from './__tests__/config-call.ts'
import { setAnswerOf, textOrAbsent, writtenLineOf } from './__tests__/config-set-call.ts'
import {
	escapedOf,
	brokenExcludesWorkspaceOf,
	garbageIndexWorkspaceOf,
	printedLocalFileOf,
	snapshotOf,
} from './__tests__/config-set-guarded-call.ts'
import {
	EXPOSED_CASES,
	FOLDER_CASES,
	LINK_CASES,
	TRACKED_CASES,
} from './__tests__/config-set-guarded-cases.ts'
import { GITIGNORE_TEXT, NOTHING_WRITTEN } from './__tests__/config-set-guarded.constants.ts'
import { SECRET_WORD } from './__tests__/config-set-private-call.constants.ts'
import { capturedSetOf, leaksWord } from './__tests__/config-set-private-call.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

import type { GuardedCase } from './__tests__/config-set-guarded.types.ts'

/** The refusal each case prints, exit 2, and the repository left as it was. */
async function expectRefused(guardedCase: GuardedCase): Promise<void> {
	const workspace = guardedCase.workspaceOf()
	const before = snapshotOf(workspace)

	const captured = await capturedSetOf({
		workspace,
		argv: guardedCase.argv ?? ['set', 'editor', 'zed'],
	})

	expect({
		answer: captured.answer,
		leak: leaksWord({ captured, word: SECRET_WORD }),
		stderr: captured.stderr,
		warnings: captured.warnings,
		thrown: captured.thrown,
		after: snapshotOf(workspace),
	}).toEqual({
		answer: { exitCode: 2, lines: [guardedCase.lineOf(workspace)] },
		leak: false,
		stderr: [],
		warnings: [],
		thrown: null,
		after: before,
	})
}

describe.skipIf(process.platform === 'win32')(
	'config set, a local file that is a link (5.1)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(LINK_CASES)('$name → the link line, exit 2, nothing written', expectRefused)
	},
)

describe('config set, a local file that is a folder (5.1)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(FOLDER_CASES)('$name → the folder line, exit 2, nothing written', expectRefused)
})

describe('config set, a local file git tracks (5.2)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(TRACKED_CASES)('$name → the tracked line, exit 2, nothing written', expectRefused)
})

describe('config set, a local file no rule ignores (5.3)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(EXPOSED_CASES)('$name → the exposed line, exit 2, nothing written', expectRefused)
})

describe(
	'config set, a local file ignored by .gitignore (5.4)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		// Passes on the lot's base: the base writes every ignored file; the row pins that the guard lets it through.
		it('an ignore line in .gitignore → written, only the written line', () => {
			const workspace = createSetWorkspace({ ignored: false })
			writeFileSync(join(workspace.root, '.gitignore'), GITIGNORE_TEXT)

			const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'] })))

			expect({
				answer,
				written: textOrAbsent(workspace.localFile)?.includes('editor: zed'),
			}).toEqual({
				answer: {
					exitCode: 0,
					lines: [writtenLineOf({ key: 'editor', file: printedLocalFileOf(workspace) })],
				},
				written: true,
			})
		})
	},
)

describe('config set, a local file git cannot judge (5.9)', { timeout: STORE_CASE_TIMEOUT }, () => {
	const CASES = [
		{
			name: 'core.excludesFile naming a folder',
			workspaceOf: brokenExcludesWorkspaceOf,
			skip: process.platform === 'win32',
		},
		{ name: 'a .git/index that is no index', workspaceOf: garbageIndexWorkspaceOf, skip: false },
	]

	it.each(CASES.filter((row) => !row.skip))(
		'$name → the not-judged line with a reason, exit 2, nothing written',
		({ workspaceOf }) => {
			const workspace = workspaceOf()
			const before = snapshotOf(workspace)
			const pattern = new RegExp(
				`^config set: ${escapedOf(printedLocalFileOf(workspace))} is not judged by git: \\S.*${escapedOf(NOTHING_WRITTEN)}$`,
			)

			const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'] })))

			expect({
				exitCode: answer.exitCode,
				lineCount: answer.lines.length,
				judged: pattern.test(answer.lines[0] ?? ''),
				after: snapshotOf(workspace),
			}).toEqual({ exitCode: 2, lineCount: 1, judged: true, after: before })
		},
	)
})
