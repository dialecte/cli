/**
 * `dialecte lot answer` when an answer hook throws (33S section 7): exit 1 with the hook message, the answer stays
 * recorded, under `--json` too. Split from lot-answer.test.ts, which holds the other `lot answer` cases.
 */
import { withAnswerHooks } from '../../test/answer-hook-scope.ts'
import { outcomeOf } from '../../test/call-outcome.ts'
import { HOOK_MESSAGE, QUESTION_LOT, QUESTION_NOW } from '../../test/lot-questions.constants.ts'
import { createQuestionLot, questionWith, readAnswerFile } from '../../test/lot-questions.ts'
import { withJson } from '../../test/lot-start-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { describe, expect, it } from 'vitest'

import type { QuestionLot } from '../../test/lot-questions.types.ts'

/** `lot answer` from the lot's repository; `words` are everything after the verb. */
function answerWith(params: { lot: QuestionLot; words: string[] }) {
	return runLot({
		cwd: params.lot.workspace.repository,
		argv: ['answer', ...params.words],
		now: QUESTION_NOW,
	})
}

describe('lot answer: a hook that throws', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('the answer recorded, the hook throws -> exit 1 with the hook message, the answer stays recorded', () => {
		const lot = createQuestionLot({ question: questionWith() })

		expect(
			outcomeOf(() =>
				withAnswerHooks({
					hooks: [
						function failing() {
							throw new Error(HOOK_MESSAGE)
						},
					],
					action: () => answerWith({ lot, words: [QUESTION_LOT, 'q1', 'keep'] }),
				}),
			),
		).toMatchObject({ value: { exitCode: 1, output: expect.stringContaining(HOOK_MESSAGE) } })
		expect(readAnswerFile({ lotFolder: lot.lotFolder, number: 1 })).toMatchObject({
			answer: 'keep',
		})
	})

	it('the same, under --json -> exit 1 with { error holding the hook message, next: null }, the answer stays recorded', () => {
		const lot = createQuestionLot({ question: questionWith() })

		expect(
			outcomeOf(() =>
				withAnswerHooks({
					hooks: [
						function failing() {
							throw new Error(HOOK_MESSAGE)
						},
					],
					action: () =>
						withJson(answerWith({ lot, words: [QUESTION_LOT, 'q1', 'keep', '--json'] })),
				}),
			),
		).toMatchObject({
			value: { exitCode: 1, json: { error: expect.stringContaining(HOOK_MESSAGE), next: null } },
		})
		expect(readAnswerFile({ lotFolder: lot.lotFolder, number: 1 })).toMatchObject({
			answer: 'keep',
		})
	})
})
