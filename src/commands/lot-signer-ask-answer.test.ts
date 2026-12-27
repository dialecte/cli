/**
 * R6: `ask answer --by` through the person row of the signer policy (SGN-1 step 2): the orchestrator, a lot session, a
 * station and an agent label are told a person signs, with no person fact and no answer.json; a placeholder is refused;
 * a person's answer is recorded.
 */
import { ANSWER_TEXT } from '../../test/ask-answer-fixtures.constants.ts'
import { askedPersonOnly, factIdsIn, readAnswerRecord } from '../../test/ask-answer-fixtures.ts'
import { workspaceFactsFolder } from '../../test/ask-fix-1-fixtures.ts'
import { STANDARD_DISK_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runAsk } from './ask.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	by: string
	outcome: string
	exitCode: number
	output: () => unknown
	facts: string[]
	signer: string | undefined
}

/** The refusal of a signer that is no person, as the `ask` command prints it. */
function noPersonOf(by: string) {
	return function refusal(): string {
		return `ask: ask answer --by ${by}: a person signs here, not an orchestrator, a lot session or a station\n`
	}
}

function placeholderOutput(): string {
	return 'ask: ask answer: refused: --by <your name> is a placeholder, not a name: sign with your own name\n'
}

function anyOutput(): unknown {
	return expect.any(String)
}

/** The row of a signer `ask answer` refuses. */
function refusedRowOf(params: { by: string; output: Row['output'] }): Row {
	return {
		...params,
		outcome: 'refused, nothing written',
		exitCode: 2,
		facts: [],
		signer: undefined,
	}
}

const ROWS: Row[] = [
	refusedRowOf({ by: 'orchestrator', output: noPersonOf('orchestrator') }),
	refusedRowOf({ by: 'lot-session', output: noPersonOf('lot-session') }),
	refusedRowOf({ by: 'test-writer', output: noPersonOf('test-writer') }),
	refusedRowOf({ by: 'claude', output: noPersonOf('claude') }),
	refusedRowOf({ by: '<your name>', output: placeholderOutput }),
	{
		by: 'michelguerin',
		outcome: 'recorded',
		exitCode: 0,
		output: anyOutput,
		facts: ['F-0001'],
		signer: 'michelguerin',
	},
]

describe('ask answer --by is a person', { timeout: STANDARD_DISK_CASE_TIMEOUT }, () => {
	it.each(ROWS)('--by $by -> $outcome', async ({ by, exitCode, output, facts, signer }) => {
		const asked = await askedPersonOnly({ documents: false })

		const result = await runAsk({
			argv: ['answer', asked.ask, ANSWER_TEXT, '--by', by],
			cwd: asked.workspace.cwd,
			environment: asked.workspace.environment,
		})

		expect({
			exitCode: result.exitCode,
			output: result.output,
			facts: factIdsIn({ folder: workspaceFactsFolder({ workspace: asked.workspace }) }),
			answer: readAnswerRecord({ asked }),
		}).toEqual({
			exitCode,
			output: output(),
			facts,
			answer: signer && expect.objectContaining({ by: signer }),
		})
	})
})
