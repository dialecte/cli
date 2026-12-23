/** `dialecte config get` names the refusals that hide a key: its local file, the policy file, git. */
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { callOf, createSetWorkspace, jsonAnswerOf } from './__tests__/config-call.ts'
import {
	OTHER_SCHEMA_FILE,
	OTHER_SCHEMA_POLICY,
	OWNERS_POLICY,
} from './__tests__/config-hidden-call.constants.ts'
import { createUnlocatedRepository } from './__tests__/config-hidden-call.ts'
import { realPathOf, setAnswerOf } from './__tests__/config-set-call.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

import type { HiddenRefusalCase, HiddenRefusalSetup } from './__tests__/config-hidden-call.types.ts'

/** The line a refusal prints: its mark, the file and line, then a problem. */
function refusalPatternOf(setup: HiddenRefusalSetup): RegExp {
	const file = setup.file.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
	return new RegExp(`^! ${file}:${setup.line}: \\S`)
}

const LOCAL_REFUSED: HiddenRefusalCase = {
	name: 'editor only in a local file of schema 2',
	key: 'editor',
	setup() {
		const workspace = createSetWorkspace({ local: OTHER_SCHEMA_FILE })
		return { workspace, file: realPathOf(workspace.localFile), line: 1 }
	},
}

const REFUSAL_CASES: HiddenRefusalCase[] = [
	{ ...LOCAL_REFUSED, name: '(6.2) ' + LOCAL_REFUSED.name },
	{
		name: '(6.3) editor in config.yml, the policy file of schema 2',
		key: 'editor',
		setup() {
			const workspace = createSetWorkspace({
				personal: 'schema: 1\neditor: zed\n',
				policy: OTHER_SCHEMA_POLICY,
			})
			return { workspace, file: realPathOf(workspace.policyFile), line: 2 }
		},
	},
	{
		name: '(6.4) hotFileOwners, the policy file of schema 2',
		key: 'hotFileOwners',
		setup() {
			const workspace = createSetWorkspace({ policy: OTHER_SCHEMA_POLICY })
			return { workspace, file: realPathOf(workspace.policyFile), line: 2 }
		},
	},
	{
		name: '(6.5) editor, git cannot locate the policy file',
		key: 'editor',
		setup() {
			const workspace = createSetWorkspace({ personal: 'schema: 1\neditor: zed\n' })
			return { workspace, cwd: createUnlocatedRepository(), file: 'git', line: 0 }
		},
	},
]

describe('config get, a key hidden by a refused file', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(REFUSAL_CASES)('$name → not set, then the refusal line, exit 1', ({ key, setup }) => {
		const refused = setup()
		const { workspace, cwd } = refused

		const answer = setAnswerOf(runConfig(callOf({ workspace, cwd, argv: ['get', key] })))

		expect(answer).toEqual({
			exitCode: 1,
			lines: [`${key}: not set`, expect.stringMatching(refusalPatternOf(refused))],
		})
	})

	it('(6.6) the local refusal with --json → in findings, refused, exit 1', () => {
		const { workspace, file } = LOCAL_REFUSED.setup()

		const answer = jsonAnswerOf(runConfig(callOf({ workspace, argv: ['get', 'editor', '--json'] })))

		expect(answer).toEqual({
			exitCode: 1,
			json: {
				schema: 1,
				key: 'editor',
				value: null,
				source: null,
				findings: [expect.objectContaining({ file: expect.stringContaining(file), refused: true })],
			},
		})
	})
})

describe('config get, a key the broken files do not hide', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('(6.1) hotFileOwners with a policy value → its value line with the policy file and line', () => {
		const workspace = createSetWorkspace({ policy: OWNERS_POLICY })

		const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['get', 'hotFileOwners'] })))

		expect(answer).toEqual({
			exitCode: 0,
			lines: [`hotFileOwners  {"a/**":{"owner":"x"}}  ${realPathOf(workspace.policyFile)}:4`],
		})
	})

	it.each([
		{
			name: 'set',
			project: 'schema: 1\nbaseBranch: main\n',
			lines: (file: string) => [`baseBranch  "main"  ${file}:2`],
			exitCode: 0,
		},
		{ name: 'not set', project: undefined, lines: () => ['baseBranch: not set'], exitCode: 1 },
	])(
		'(6.7) baseBranch $name, local and policy files broken → its value, or no line naming them',
		({ project, lines, exitCode }) => {
			const workspace = createSetWorkspace({
				project,
				local: OTHER_SCHEMA_FILE,
				policy: OTHER_SCHEMA_POLICY,
			})

			const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['get', 'baseBranch'] })))

			expect(answer).toEqual({ exitCode, lines: lines(realPathOf(workspace.projectFile)) })
		},
	)

	it('(6.8) hotFileOwners, config.yml of schema 2 → only not set, config.yml is no source of a policy key', () => {
		const workspace = createSetWorkspace({ personal: 'schema: 2\n' })

		const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['get', 'hotFileOwners'] })))

		expect(answer).toEqual({ exitCode: 1, lines: ['hotFileOwners: not set'] })
	})

	it('(6.9) editor, config.yml of schema 2 → not set, then the config.yml refusal line', () => {
		const workspace = createSetWorkspace({ personal: 'schema: 2\n' })
		const refusal = refusalPatternOf({
			workspace,
			file: realPathOf(workspace.personalFile),
			line: 1,
		})

		const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['get', 'editor'] })))

		expect(answer).toEqual({
			exitCode: 1,
			lines: ['editor: not set', expect.stringMatching(refusal)],
		})
	})
})
