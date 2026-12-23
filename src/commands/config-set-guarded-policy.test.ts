/** `dialecte config set` judges the value against the policy bound and refuses on a policy file it cannot read. */
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { callOf, createSetWorkspace } from './__tests__/config-call.ts'
import {
	realPathOf,
	setAnswerOf,
	textOrAbsent,
	writtenLineOf,
} from './__tests__/config-set-call.ts'
import { printedLocalFileOf, snapshotOf } from './__tests__/config-set-guarded-call.ts'
import { POLICY_FILE_CASES } from './__tests__/config-set-guarded-cases.ts'
import { BUDGET_BOUND_POLICY } from './__tests__/config-set-guarded.constants.ts'
import { runConfig } from './config.ts'

import { describe, expect, it } from 'vitest'

describe(
	'config set, a value outside its policy bound (5.5)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('load.budget 9 under max 4 → the bound line naming no value, exit 2, nothing written', () => {
			const workspace = createSetWorkspace({ policy: BUDGET_BOUND_POLICY })
			const before = snapshotOf(workspace)

			const answer = setAnswerOf(
				runConfig(callOf({ workspace, argv: ['set', 'load.budget', '9'] })),
			)

			expect({ answer, after: snapshotOf(workspace) }).toEqual({
				answer: {
					exitCode: 2,
					lines: [
						`config set: load.budget: 'load.budget' is outside its policy bound max 4 (${realPathOf(workspace.policyFile)}:4)`,
					],
				},
				after: before,
			})
		})
	},
)

describe('config set, a policy file it cannot read (5.6)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(POLICY_FILE_CASES)(
		'$name → the policy file line with its problem, exit 2, nothing written',
		(guardedCase) => {
			const workspace = guardedCase.workspaceOf()
			const before = snapshotOf(workspace)

			const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['set', 'editor', 'zed'] })))

			expect({ answer, after: snapshotOf(workspace) }).toEqual({
				answer: { exitCode: 2, lines: [guardedCase.lineOf(workspace)] },
				after: before,
			})
		},
	)
})

describe('config set, a value inside the bound (5.7)', { timeout: STORE_CASE_TIMEOUT }, () => {
	// Both rows pass on the lot's base: the base writes every value; they pin that the guard lets these through.
	it.each([
		{ name: 'load.budget 3 under max 4', key: 'load.budget', value: '3', written: 'budget: 3' },
		{
			name: 'editor zed with a bound on another key',
			key: 'editor',
			value: 'zed',
			written: 'editor: zed',
		},
	])('$name → written, only the written line', ({ key, value, written }) => {
		const workspace = createSetWorkspace({ policy: BUDGET_BOUND_POLICY })

		const answer = setAnswerOf(runConfig(callOf({ workspace, argv: ['set', key, value] })))

		expect({ answer, written: textOrAbsent(workspace.localFile)?.includes(written) }).toEqual({
			answer: {
				exitCode: 0,
				lines: [writtenLineOf({ key, file: printedLocalFileOf(workspace) })],
			},
			written: true,
		})
	})
})
