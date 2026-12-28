/**
 * R7: who answers a question of `lot answer` (SGN-1 step 2): a person question takes a person only (the orchestrator, a
 * lot session, a station and an agent label are told a person signs, no answer file); a caller question takes any
 * signer; a placeholder is refused on both.
 */
import { realpathSync } from 'node:fs'

import {
	KEEP_OR_REPLACE,
	PERSON_ACCEPT_OR_FIX,
	QUESTION_LOT,
	QUESTION_NOW,
} from '../../test/lot-questions.constants.ts'
import { createQuestionLot, readAnswerFile } from '../../test/lot-questions.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotStatusQuestionRecord } from '../factory/json-schema/generated/lot-status.schema.generated.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	kind: 'person' | 'caller'
	by: string
	outcome: string
	question: LotStatusQuestionRecord
	answer: string
	exitCode: number
	output: () => unknown
	signer: string | undefined
}

/** The refusal of a signer that is no person: no place is named, the question has no place check. */
function noPersonOf(by: string) {
	return function refusal(): string {
		return `lot answer --by ${by}: a person signs here, not an orchestrator, a lot session or a station`
	}
}

function placeholderOutput(): string {
	return 'answer: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

function anyOutput(): unknown {
	return expect.any(String)
}

/** A row of the person question the signer is refused on. */
function personRefusedRowOf(params: { by: string; output: Row['output'] }): Row {
	return {
		...params,
		kind: 'person',
		outcome: 'refused, no answer file',
		question: PERSON_ACCEPT_OR_FIX,
		answer: 'accept',
		exitCode: 2,
		signer: undefined,
	}
}

/** A row of the caller question `by` answers. */
function callerAnsweredRowOf(by: string): Row {
	return {
		by,
		kind: 'caller',
		outcome: 'answered',
		question: KEEP_OR_REPLACE,
		answer: 'keep',
		exitCode: 0,
		output: anyOutput,
		signer: by,
	}
}

const ROWS: Row[] = [
	personRefusedRowOf({ by: 'orchestrator', output: noPersonOf('orchestrator') }),
	personRefusedRowOf({ by: 'lot-session', output: noPersonOf('lot-session') }),
	personRefusedRowOf({ by: 'test-writer', output: noPersonOf('test-writer') }),
	personRefusedRowOf({ by: 'claude', output: noPersonOf('claude') }),
	personRefusedRowOf({ by: '<your name>', output: placeholderOutput }),
	{
		by: 'michelguerin',
		kind: 'person',
		outcome: 'answered',
		question: PERSON_ACCEPT_OR_FIX,
		answer: 'accept',
		exitCode: 0,
		output: anyOutput,
		signer: 'michelguerin',
	},
	callerAnsweredRowOf('orchestrator'),
	callerAnsweredRowOf('lot-session'),
	callerAnsweredRowOf('test-writer'),
	callerAnsweredRowOf('claude'),
	{
		...personRefusedRowOf({ by: '<your name>', output: placeholderOutput }),
		kind: 'caller',
		question: KEEP_OR_REPLACE,
		answer: 'keep',
	},
]

describe('lot answer --by and who the question asks', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)(
		'a $kind question --by $by -> $outcome',
		({ question, answer, by, exitCode, output, signer }) => {
			const lot = createQuestionLot({ question })
			const main = realpathSync(lot.workspace.repository)

			const result = runLot({
				cwd: main,
				argv: ['answer', QUESTION_LOT, 'q1', answer, '--by', by],
				now: QUESTION_NOW,
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				file: readAnswerFile({ lotFolder: lot.lotFolder, number: 1 }),
			}).toEqual({
				exitCode,
				output: output(),
				file: signer && expect.objectContaining({ by: signer }),
			})
		},
	)
})
