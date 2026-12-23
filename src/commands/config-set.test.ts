/** `dialecte config set <key> <value>` writes a personal key of this repository to `.dialecterc.local` at the checkout top. */
import { chmodSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { addLinkedWorktree } from '../lib/config/__tests__/settings-workspace.ts'
import { callOf, createSetWorkspace } from './__tests__/config-call.ts'
import {
	LOCAL_FILE_HEADER,
	LOCAL_FILE_NAME,
	CANNOT_WRITE_PATTERN,
} from './__tests__/config-set-call.constants.ts'
import {
	realPathOf,
	otherFilesOf,
	setAnswerOf,
	textOrAbsent,
	writtenLineOf,
} from './__tests__/config-set-call.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

const CANNOT_WRITE_HERE = process.platform === 'win32' || process.getuid?.() === 0

describe('config set, the file written', { timeout: STORE_CASE_TIMEOUT }, () => {
	const CASES: { name: string; before?: string; argv: string[]; key: string; after: string }[] = [
		{
			name: 'no local file → created with its header, schema 1 and the value',
			argv: ['set', 'editor', 'zed'],
			key: 'editor',
			after: `${LOCAL_FILE_HEADER}editor: zed\n`,
		},
		{
			name: 'a changed key keeps the comments, the blank lines and the key order around it',
			before:
				'# mine\nschema: 1\n\n# the editor\neditor: code # trailing\nload:\n  budget: 1\n\n# end\n',
			argv: ['set', 'editor', 'zed'],
			key: 'editor',
			after:
				'# mine\nschema: 1\n\n# the editor\neditor: zed # trailing\nload:\n  budget: 1\n\n# end\n',
		},
		{
			name: 'a new key is added after the others, every line before it byte for byte',
			before: '# mine\nschema: 1\n\n# the editor\neditor: code # trailing\n',
			argv: ['set', 'load.budget', '3'],
			key: 'load.budget',
			after: '# mine\nschema: 1\n\n# the editor\neditor: code # trailing\nload:\n  budget: 3\n',
		},
		{
			name: 'a nested path beside load: { budget: 1 } → the nested value replaced',
			before: 'schema: 1\nload:\n  budget: 1\n',
			argv: ['set', 'load.budget', '3'],
			key: 'load.budget',
			after: 'schema: 1\nload:\n  budget: 3\n',
		},
		{
			name: 'a nested path beside load: {budget: 1} (flow style) → the nested value replaced',
			before: 'schema: 1\nload: {budget: 1}\n',
			argv: ['set', 'load.budget', '3'],
			key: 'load.budget',
			after: 'schema: 1\nload: {budget: 3}\n',
		},
		{
			name: 'a CRLF file stays CRLF, every untouched line identical',
			before: '# mine\r\nschema: 1\r\neditor: code\r\nload:\r\n  budget: 1\r\n',
			argv: ['set', 'editor', 'zed'],
			key: 'editor',
			after: '# mine\r\nschema: 1\r\neditor: zed\r\nload:\r\n  budget: 1\r\n',
		},
	]

	it.each(CASES)('$name', ({ before, argv, key, after }) => {
		const workspace = createSetWorkspace({ local: before })

		expect({
			answer: setAnswerOf(runConfig(callOf({ workspace, argv }))),
			file: textOrAbsent(workspace.localFile),
			others: otherFilesOf(workspace),
		}).toEqual({
			answer: { exitCode: 0, lines: [writtenLineOf({ key, file: workspace.localFile })] },
			file: after,
			others: [null, null, null],
		})
	})
})

describe('config set, where it runs from', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('from a linked worktree → the main checkout file is written, the worktree holds none', () => {
		const workspace = createSetWorkspace()
		const linked = addLinkedWorktree(workspace)

		const answer = setAnswerOf(
			runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'], cwd: linked })),
		)

		expect({
			answer,
			main: textOrAbsent(workspace.localFile),
			linked: existsSync(join(linked, LOCAL_FILE_NAME)),
			others: otherFilesOf(workspace),
		}).toEqual({
			answer: {
				exitCode: 0,
				lines: [writtenLineOf({ key: 'editor', file: workspace.localFile })],
			},
			main: `${LOCAL_FILE_HEADER}editor: zed\n`,
			linked: false,
			others: [null, null, null],
		})
	})

	it('from a subfolder → the file at the checkout top is written, the subfolder holds none', () => {
		const workspace = createSetWorkspace()
		const subfolder = join(workspace.root, 'packages', 'deep')
		mkdirSync(subfolder, { recursive: true })

		const answer = setAnswerOf(
			runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'], cwd: subfolder })),
		)

		expect({
			answer,
			top: textOrAbsent(workspace.localFile),
			subfolder: existsSync(join(subfolder, LOCAL_FILE_NAME)),
			others: otherFilesOf(workspace),
		}).toEqual({
			answer: {
				exitCode: 0,
				lines: [writtenLineOf({ key: 'editor', file: workspace.localFile })],
			},
			top: `${LOCAL_FILE_HEADER}editor: zed\n`,
			subfolder: false,
			others: [null, null, null],
		})
	})
})

describe('config set, the checkout top cannot be written', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.skipIf(CANNOT_WRITE_HERE)(
		'a read-only checkout top → the cannot-write line naming the file and an error code, no file and no temp file',
		() => {
			const workspace = createSetWorkspace()
			chmodSync(workspace.root, 0o555)
			try {
				const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'] })))
				const match = CANNOT_WRITE_PATTERN.exec(answer.lines[0] ?? '')

				expect({
					exitCode: answer.exitCode,
					lineCount: answer.lines.length,
					file: match?.[1],
					code: match?.[2] === undefined ? undefined : 'coded',
					leftovers: readdirSync(workspace.root).filter((name) => name.startsWith(LOCAL_FILE_NAME)),
				}).toEqual({
					exitCode: 2,
					lineCount: 1,
					file: realPathOf(workspace.localFile),
					code: 'coded',
					leftovers: [],
				})
			} finally {
				chmodSync(workspace.root, 0o755)
			}
		},
	)
})

describe('config set, no temporary file is left', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('after a write → no .tmp file in the checkout top', () => {
		const workspace = createSetWorkspace()
		runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'] }))

		expect(readdirSync(workspace.root).filter((name) => name.endsWith('.tmp'))).toEqual([])
	})

	it.skipIf(CANNOT_WRITE_HERE)('after a refused write → no .tmp file in the checkout top', () => {
		const workspace = createSetWorkspace()
		chmodSync(workspace.root, 0o555)
		try {
			runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'] }))

			expect(readdirSync(workspace.root).filter((name) => name.endsWith('.tmp'))).toEqual([])
		} finally {
			chmodSync(workspace.root, 0o755)
		}
	})
})
