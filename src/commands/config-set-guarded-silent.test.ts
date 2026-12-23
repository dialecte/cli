/** `dialecte config set` prints no value in a refusal of the local file or the policy: the word is nowhere. */
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createSetWorkspace } from './__tests__/config-call.ts'
import { realPathOf } from './__tests__/config-set-call.ts'
import {
	FOLDER_CASES,
	LINK_CASES,
	POLICY_FILE_CASES,
	TRACKED_CASES,
} from './__tests__/config-set-guarded-cases.ts'
import { PROCESSES_BOUND_POLICY } from './__tests__/config-set-guarded.constants.ts'
import { SECRET_WORD } from './__tests__/config-set-private-call.constants.ts'
import { capturedSetOf, leaksWord } from './__tests__/config-set-private-call.ts'

import { describe, expect, it } from 'vitest'

import type { GuardedCase } from './__tests__/config-set-guarded.types.ts'

/** The refusals of the bound, the link, the folder, the tracked file and the policy file, each holding the word. */
const CASES: GuardedCase[] = [
	{
		name: 'a value outside a oneOf bound',
		argv: ['set', 'personProcesses', `["${SECRET_WORD}"]`],
		workspaceOf: () => createSetWorkspace({ policy: PROCESSES_BOUND_POLICY }),
		lineOf: (workspace) =>
			`config set: personProcesses: 'personProcesses' is outside its policy bound oneOf ["zsh"] (${realPathOf(workspace.policyFile)}:4)`,
	},
	...(process.platform === 'win32' ? [] : LINK_CASES),
	...FOLDER_CASES,
	...TRACKED_CASES,
	...POLICY_FILE_CASES,
]

describe(
	'config set, a refusal never prints the value (5.8)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(CASES)('$name → exit 2, its refusal line, the word nowhere', async (guardedCase) => {
			const workspace = guardedCase.workspaceOf()
			const argv = guardedCase.argv ?? ['set', 'editor', SECRET_WORD]

			const captured = await capturedSetOf({ workspace, argv })

			expect({
				thrown: captured.thrown,
				answer: captured.answer,
				leak: leaksWord({ captured, word: SECRET_WORD }),
				stderr: captured.stderr,
				warnings: captured.warnings,
			}).toEqual({
				thrown: null,
				answer: { exitCode: 2, lines: [guardedCase.lineOf(workspace)] },
				leak: false,
				stderr: [],
				warnings: [],
			})
		})
	},
)
