import { WORKSPACE_REPO_KEY } from '../../test/config-workspace.constants.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
/** `dialecte config list` names a private list and its source, never its words; `get` still prints it. */
import { PRIVATE_WORD_MASK } from '../lib/rules/mask-private-words.constants.ts'
import { callOf, createSetWorkspace, answerOf } from './__tests__/config-call.ts'
import {
	CONSUMER_NAMES_LINE,
	FORBIDDEN_WORDS_LINE,
	PRIVATE_LISTS_PERSONAL,
} from './__tests__/config-hidden-call.constants.ts'
import { silentCallOf } from './__tests__/config-hidden-call.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

describe('config list, the private lists', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('(6.9) both lists set → the name, the mask and the source of each, no word on any line', async () => {
		const workspace = createSetWorkspace({ personal: PRIVATE_LISTS_PERSONAL })
		const file = workspace.personalFile

		const call = await silentCallOf({ workspace, argv: ['list'] })

		expect(call).toMatchObject({
			exitCode: 0,
			leaked: false,
			lines: [
				`forbiddenWords  ${PRIVATE_WORD_MASK}  ${file}:${FORBIDDEN_WORDS_LINE}`,
				`consumerNames  ${PRIVATE_WORD_MASK}  ${file}:${CONSUMER_NAMES_LINE} (repos ${WORKSPACE_REPO_KEY})`,
			],
		})
	})

	it('(6.11) the same with --json → value null, hidden true, the source; no word in the JSON', async () => {
		const workspace = createSetWorkspace({ personal: PRIVATE_LISTS_PERSONAL })
		const file = workspace.personalFile

		const call = await silentCallOf({ workspace, argv: ['list', '--json'] })

		expect({ leaked: call.leaked, values: (call.json as { values: unknown[] }).values }).toEqual({
			leaked: false,
			values: [
				{
					key: 'forbiddenWords',
					value: null,
					hidden: true,
					source: { kind: 'personal', file, line: FORBIDDEN_WORDS_LINE },
				},
				{
					key: 'consumerNames',
					value: null,
					hidden: true,
					source: {
						kind: 'repo',
						file,
						line: CONSUMER_NAMES_LINE,
						repo: WORKSPACE_REPO_KEY,
					},
				},
			],
		})
	})

	// 6.10, 6.10b, 6.13 and 6.14 pass on the lot's base: the base prints no private list it was not given, a refused
	// list has no value to print, `get` prints the list it is asked for and `personProcesses` is not a private list.
	it('(6.10) no private list → no line for either', () => {
		const workspace = createSetWorkspace({ personal: 'schema: 1\neditor: zed\n' })

		const { lines } = answerOf(runConfig(callOf({ workspace, argv: ['list'] })))

		expect(lines).toEqual([`editor  "zed"  ${workspace.personalFile}:2`])
	})

	it('(6.10b) forbiddenWords: 3, refused → the finding line, no value line, no word', async () => {
		const workspace = createSetWorkspace({ personal: 'schema: 1\nforbiddenWords: 3\n' })

		const call = await silentCallOf({ workspace, argv: ['list'] })

		expect(call).toMatchObject({
			exitCode: 0,
			leaked: false,
			lines: [expect.stringMatching(/^! \S+:2: forbiddenWords: \S/)],
		})
	})

	it('(6.13) get forbiddenWords → its words and its source', () => {
		const workspace = createSetWorkspace({ personal: PRIVATE_LISTS_PERSONAL })

		const answer = answerOf(runConfig(callOf({ workspace, argv: ['get', 'forbiddenWords'] })))

		expect(answer).toEqual({
			exitCode: 0,
			lines: [`forbiddenWords  ["qzvalueword"]  ${workspace.personalFile}:${FORBIDDEN_WORDS_LINE}`],
		})
	})

	it('(6.14) personProcesses: [zsh] → printed in list', () => {
		const workspace = createSetWorkspace({ personal: 'schema: 1\npersonProcesses: [zsh]\n' })

		const { lines } = answerOf(runConfig(callOf({ workspace, argv: ['list'] })))

		expect(lines).toEqual([`personProcesses  ["zsh"]  ${workspace.personalFile}:2`])
	})
})
