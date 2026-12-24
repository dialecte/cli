/** `lot answer --json` against `lot-answer.schema.json`, version 1: the nested answer, and the failure when the answer hook throws. */
import { withAnswerHooks } from '../../test/answer-hook-scope.ts'
import { HOOK_MESSAGE, QUESTION_LOT, QUESTION_NOW } from '../../test/lot-questions.constants.ts'
import {
	createQuestionLot,
	questionWith,
	readAnswerFile,
	recordedOf,
	writeAnswerFile,
} from '../../test/lot-questions.ts'
import { lotAnswerFaultsOf } from '../../test/lot-status-schema.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const WAIT_LINE = `dialecte lot wait ${QUESTION_LOT}`

type NestedRow = {
	title: string
	/** The answers already recorded before the call. */
	recordedBefore: ReturnType<typeof recordedOf>[]
	recorded: 'new' | 'already'
}

const NESTED_ROWS: NestedRow[] = [
	{ title: 'a new answer', recordedBefore: [], recorded: 'new' },
	{ title: 'the same answer again', recordedBefore: [recordedOf()], recorded: 'already' },
]

/** `lot answer q1 keep` of the lot, in the form asked. */
function answerOf(params: { workspace: string; json: boolean }) {
	return runLot({
		cwd: params.workspace,
		argv: ['answer', QUESTION_LOT, 'q1', 'keep', ...(params.json ? ['--json'] : [])],
		now: QUESTION_NOW,
	})
}

describe('lot answer --json, the nested answer', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(NESTED_ROWS)(
		'$title -> { schema, recorded, next the wait line, also [], status } with the status as lot status prints it, no fault',
		({ recordedBefore, recorded }) => {
			const lot = createQuestionLot({ question: questionWith() })
			for (const record of recordedBefore) writeAnswerFile({ lotFolder: lot.lotFolder, record })

			const result = answerOf({ workspace: lot.workspace.repository, json: true })
			const json: unknown = JSON.parse(result.output)
			const { forecast: _forecast, ...status } = JSON.parse(
				runLot({ cwd: lot.workspace.repository, argv: ['status', QUESTION_LOT, '--json'] }).output,
			) as Record<string, unknown>

			expect({ exitCode: result.exitCode, faults: lotAnswerFaultsOf(json), json }).toEqual({
				exitCode: 0,
				faults: [],
				json: { schema: 1, recorded, next: WAIT_LINE, also: [], status },
			})
		},
	)
})

describe('lot answer, the text form', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a new answer -> its next line is the wait line, as before the nesting', () => {
		const lot = createQuestionLot({ question: questionWith() })

		const lines = answerOf({ workspace: lot.workspace.repository, json: false }).output.split('\n')

		expect(lines.filter((line) => line.startsWith('next: '))).toEqual([`next: ${WAIT_LINE}`])
		expect(lines.filter((line) => line.startsWith('also: '))).toEqual([])
	})
})

describe('lot answer --json, the hook fails', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a throwing answer hook -> exit 1, the failure document with version 1 and no fault, the answer recorded', () => {
		const lot = createQuestionLot({ question: questionWith() })

		const result = withAnswerHooks({
			hooks: [
				function failing() {
					throw new Error(HOOK_MESSAGE)
				},
			],
			action: () =>
				runLot({
					cwd: lot.workspace.repository,
					argv: ['answer', QUESTION_LOT, 'q1', 'keep', '--json'],
					now: QUESTION_NOW,
				}),
		})
		const json: unknown = JSON.parse(result.output)

		expect({
			exitCode: result.exitCode,
			faults: lotAnswerFaultsOf(json),
			json,
			recorded: readAnswerFile({ lotFolder: lot.lotFolder, number: 1 }),
		}).toEqual({
			exitCode: 1,
			faults: [],
			json: { schema: 1, error: expect.stringContaining(HOOK_MESSAGE), next: null },
			recorded: expect.objectContaining({ answer: 'keep' }),
		})
	})
})
