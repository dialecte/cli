/** The old forbidden-words file: `config list`, `get` and `check` name its line and never a word of it. */
import { HOST_PLATFORM } from '../../test/config-workspace.constants.ts'
import { createConfigWorkspace } from '../../test/config-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { FORBIDDEN_WORDS_FILE_PROBLEM } from '../lib/config/find-old-homes.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

import type { ConfigWorkspace } from '../../test/config-workspace.types.ts'
import type { RunConfigParams } from './config.types.ts'

const PERSONAL = 'schema: 1\nforbiddenWords: [qzother1]\n'
const OLD_FILE = '# words\nqzalpha1\n'
const FILE_KEY = 'forbidden-words'

/** What `runConfig` is called with on `workspace`, on the host platform. */
function callOf(params: { workspace: ConfigWorkspace; argv: string[] }): RunConfigParams {
	const { workspace } = params
	return {
		cwd: workspace.root,
		argv: params.argv,
		environment: workspace.environment,
		platform: HOST_PLATFORM,
		home: workspace.home,
	}
}

/** The old file's problem, as the settings seam words it: only the personal file is named. */
function problemOf(workspace: ConfigWorkspace): string {
	return fillMessage({
		template: FORBIDDEN_WORDS_FILE_PROBLEM,
		values: { file: workspace.personalFile },
	})
}

/** The lines of one verb's output. */
function linesOf(params: { workspace: ConfigWorkspace; argv: string[] }): {
	exitCode: number
	lines: string[]
} {
	const result = runConfig(callOf(params))
	return { exitCode: result.exitCode, lines: result.output.split('\n') }
}

describe('the old forbidden-words file', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('list and check name the file line only, never the word', () => {
		const workspace = createConfigWorkspace({ personal: PERSONAL, forbiddenWords: OLD_FILE })
		const line = `${workspace.forbiddenWordsFile}:2: ${FILE_KEY}: ${problemOf(workspace)}`

		const list = linesOf({ workspace, argv: ['list'] })
		const check = linesOf({ workspace, argv: ['check'] })

		expect({
			list: { exitCode: list.exitCode, line: list.lines.includes(`! ${line}`) },
			check: { exitCode: check.exitCode, line: check.lines.includes(`✗ ${line}`) },
			leaks: [...list.lines, ...check.lines].some((text) => text.includes('qzalpha1')),
		}).toEqual({
			list: { exitCode: 0, line: true },
			check: { exitCode: 1, line: true },
			leaks: false,
		})
	})

	it('get forbiddenWords with the key unset → not set, then the same line', () => {
		const workspace = createConfigWorkspace({ personal: 'schema: 1\n', forbiddenWords: OLD_FILE })

		expect(linesOf({ workspace, argv: ['get', 'forbiddenWords'] })).toEqual({
			exitCode: 1,
			lines: [
				'forbiddenWords: not set',
				`! ${workspace.forbiddenWordsFile}:2: ${FILE_KEY}: ${problemOf(workspace)}`,
			],
		})
	})

	it.each(['list', 'check'])('%s --json holds the refused finding and no word', (verb) => {
		const workspace = createConfigWorkspace({ personal: PERSONAL, forbiddenWords: OLD_FILE })

		const result = runConfig(callOf({ workspace, argv: [verb, '--json'] }))

		expect({
			findings: (JSON.parse(result.output) as { findings: unknown[] }).findings,
			leaks: result.output.includes('qzalpha1'),
		}).toEqual({
			findings: [
				{
					file: workspace.forbiddenWordsFile,
					line: 2,
					key: FILE_KEY,
					problem: problemOf(workspace),
					refused: true,
				},
			],
			leaks: false,
		})
	})

	it('three words, one missing from config.yml → one finding at line 1, none of the words printed', () => {
		const workspace = createConfigWorkspace({
			personal: PERSONAL,
			forbiddenWords: 'qzalpha1\nQZÉBETA1\nqzgamma1\n',
		})

		const list = linesOf({ workspace, argv: ['list'] })
		const printed = list.lines.join('\n').toLowerCase()

		expect({
			found: list.lines.filter((text) => text.includes(`${FILE_KEY}:`)),
			leaks: ['qzalpha1', 'qzébeta1', 'qzgamma1'].filter((word) => printed.includes(word)),
		}).toEqual({
			found: [`! ${workspace.forbiddenWordsFile}:1: ${FILE_KEY}: ${problemOf(workspace)}`],
			leaks: [],
		})
	})

	it('a git key forbiddenWords not in config.yml → its refusal line, no word (passes on the base)', () => {
		const workspace = createConfigWorkspace({
			personal: 'schema: 1\n',
			gitConfig: { 'dialecte.forbiddenWords': 'qzalpha1,qzbeta12' },
		})

		const check = linesOf({ workspace, argv: ['check'] })

		expect({
			line: check.lines.includes(
				`✗ git config:0: dialecte.forbiddenWords: this git key is no longer read and ${workspace.personalFile} does not hold its value: write forbiddenWords there`,
			),
			leaks: check.lines.some((text) =>
				['qzalpha1', 'qzbeta12'].some((word) => text.includes(word)),
			),
		}).toEqual({ line: true, leaks: false })
	})
})
