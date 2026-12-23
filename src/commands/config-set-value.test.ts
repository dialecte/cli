/** `dialecte config set` never reads the value text as YAML: JSON when it is JSON, else the text itself, written back equal. */
import { existsSync } from 'node:fs'

import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { CONFIG_USAGE_LINES } from './__tests__/config-call.constants.ts'
import { callOf, createSetWorkspace } from './__tests__/config-call.ts'
import {
	otherFilesOf,
	setAnswerOf,
	textOrAbsent,
	writtenLineOf,
} from './__tests__/config-set-call.ts'
import {
	FIELD_OUTSIDE_LINE,
	NOT_A_TEXT_LINE,
} from './__tests__/config-set-private-call.constants.ts'
import {
	capturedSetOf,
	leaksWord,
	localValueOf,
	spawnedCliOf,
} from './__tests__/config-set-private-call.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

const FIELD_WORD = 'qzfield'

describe(
	'config set, a text YAML would read as another value',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		const TEXTS = ['~', '0x1F']

		it.each(TEXTS)('editor %j → written as that text, read back as that text', async (text) => {
			const workspace = createSetWorkspace()

			const captured = await capturedSetOf({ workspace, argv: ['set', 'editor', text] })

			expect({
				answer: captured.answer,
				value: localValueOf({ workspace, key: 'editor' }),
			}).toEqual({
				answer: {
					exitCode: 0,
					lines: [writtenLineOf({ key: 'editor', file: workspace.localFile })],
				},
				value: text,
			})
		})
	},
)

describe('config set, a value that is JSON', { timeout: STORE_CASE_TIMEOUT }, () => {
	const CASES: { name: string; key: string; text: string; read: unknown }[] = [
		{ name: '3', key: 'load.budget', text: '3', read: { budget: 3 } },
		{ name: 'a list', key: 'personProcesses', text: '["zsh","node"]', read: ['zsh', 'node'] },
		{ name: 'a mapping', key: 'load', text: '{"budget":2}', read: { budget: 2 } },
		{ name: 'a quoted true', key: 'editor', text: '"true"', read: 'true' },
		{ name: 'a word that is no JSON', key: 'editor', text: 'code', read: 'code' },
	]

	it.each(CASES)('$name → read as its JSON value, or as the text', async ({ key, text, read }) => {
		const workspace = createSetWorkspace()

		const captured = await capturedSetOf({ workspace, argv: ['set', key, text] })

		expect({
			answer: captured.answer,
			value: localValueOf({ workspace, key: key.split('.')[0] ?? key }),
		}).toEqual({
			answer: { exitCode: 0, lines: [writtenLineOf({ key, file: workspace.localFile })] },
			value: read,
		})
	})

	it('true → read as the boolean, which editor refuses as not a text, nothing written', async () => {
		const workspace = createSetWorkspace()

		const captured = await capturedSetOf({ workspace, argv: ['set', 'editor', 'true'] })

		expect({ answer: captured.answer, file: textOrAbsent(workspace.localFile) }).toEqual({
			answer: { exitCode: 2, lines: [NOT_A_TEXT_LINE] },
			file: null,
		})
	})
})

describe(
	'config set, a text the YAML library would throw on, warn on or read otherwise',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		const TEXTS = [
			'*qzvalueword',
			'&qzvalueword',
			'!qzvalueword',
			'<<: qzvalueword',
			'{[qzvalueword]: 1}',
			'&a [*a]',
			'a\n---\nb',
			'code #wait',
			"'x'",
			'\uFEFFx',
			'x\r\ny',
		]

		it.each(TEXTS)(
			'editor %j → written as that exact text, no throw, no warning, no stderr',
			async (text) => {
				const workspace = createSetWorkspace()

				const captured = await capturedSetOf({ workspace, argv: ['set', 'editor', text] })

				expect({ captured, value: localValueOf({ workspace, key: 'editor' }) }).toEqual({
					captured: {
						thrown: null,
						warnings: [],
						stderr: [],
						answer: {
							exitCode: 0,
							lines: [writtenLineOf({ key: 'editor', file: workspace.localFile })],
						},
					},
					value: text,
				})
			},
		)

		const LONG = [
			{ name: '100 000 characters', text: 'x'.repeat(100_000) },
			{ name: 'a NUL inside', text: 'x\u0000y' },
		]

		it.each(LONG)('$name → written and read back equal', async ({ text }) => {
			const workspace = createSetWorkspace()

			const captured = await capturedSetOf({ workspace, argv: ['set', 'editor', text] })

			expect({
				exitCode: captured.answer?.exitCode,
				value: localValueOf({ workspace, key: 'editor' }),
			}).toEqual({
				exitCode: 0,
				value: text,
			})
		})
	},
)

describe('config set, a field outside the allowed ones', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('set load with a field → the line naming the allowed fields, nothing written', async () => {
		const workspace = createSetWorkspace()
		const others = otherFilesOf(workspace)

		const captured = await capturedSetOf({
			workspace,
			argv: ['set', 'load', `{"${FIELD_WORD}": 1}`],
		})

		expect({
			answer: captured.answer,
			file: textOrAbsent(workspace.localFile),
			others: otherFilesOf(workspace),
		}).toEqual({
			answer: { exitCode: 2, lines: [FIELD_OUTSIDE_LINE] },
			file: null,
			others,
		})
	})

	it('set editor [1] → the not-a-text line', async () => {
		const workspace = createSetWorkspace()

		const captured = await capturedSetOf({ workspace, argv: ['set', 'editor', '[1]'] })

		expect({ answer: captured.answer, file: textOrAbsent(workspace.localFile) }).toEqual({
			answer: { exitCode: 2, lines: [NOT_A_TEXT_LINE] },
			file: null,
		})
	})

	it('the same refusal → the field is on no line, no stderr, no warning and no thrown name', async () => {
		const workspace = createSetWorkspace()

		const captured = await capturedSetOf({
			workspace,
			argv: ['set', 'load', `{"${FIELD_WORD}": 1}`],
		})

		expect({
			thrown: captured.thrown,
			exitCode: captured.answer?.exitCode,
			warnings: captured.warnings,
			stderr: captured.stderr,
			leak: leaksWord({ captured, word: FIELD_WORD }),
		}).toEqual({ thrown: null, exitCode: 2, warnings: [], stderr: [], leak: false })
	})
})

describe('config set, the reading of the arguments', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('set editor --wait → exit 2, the usage lines, --wait on no line, nothing written', () => {
		const workspace = createSetWorkspace()

		const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['set', 'editor', '--wait'] })))

		expect({ answer, file: existsSync(workspace.localFile) }).toEqual({
			answer: { exitCode: 2, lines: [...CONFIG_USAGE_LINES] },
			file: false,
		})
	})

	it('set editor -h → the help, exit 0, no file', () => {
		const workspace = createSetWorkspace()

		const run = spawnedCliOf({ workspace, argv: ['config', 'set', 'editor', '-h'] })

		expect({
			status: run.status,
			help: CONFIG_USAGE_LINES.map((line) => run.stdout.replace(/\s+/g, ' ').includes(line)),
			file: existsSync(workspace.localFile),
		}).toEqual({ status: 0, help: CONFIG_USAGE_LINES.map(() => true), file: false })
	})

	it('set editor -- --wait → written as the text --wait', () => {
		const workspace = createSetWorkspace()

		const answer = setAnswerOf(
			runConfig(callOf({ workspace, argv: ['set', 'editor', '--', '--wait'] })),
		)

		expect({ answer, value: localValueOf({ workspace, key: 'editor' }) }).toEqual({
			answer: { exitCode: 0, lines: [writtenLineOf({ key: 'editor', file: workspace.localFile })] },
			value: '--wait',
		})
	})
})
