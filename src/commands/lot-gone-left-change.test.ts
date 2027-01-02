/**
 * `lot gone <case>` over the cases of a file that left the change: a case of a deleted new file and of a restored file
 * are retired (exit 0, the `retired` line); a case still in a changed file is refused `stillListed`, whose text says a
 * red is retired only when its case left the file or the change.
 */
import { GONE_AT, NEW_LABEL } from '../../test/left-change-lot.constants.ts'
import { newFileDeletedLotOf, restoredLotOf } from '../../test/left-change-lot.ts'
import { A4_CALL, A4_LABEL, RETIRE_FILE, RETIRE_PERSON } from '../../test/retire-lot.constants.ts'
import { retire, retireWordsOf, retireTestOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { linesOf } from '../lib/print/print.ts'
import { RETIRE_LINES } from './lot-retire.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** What `lot gone` shows for `testCase` of `stranded` run by a person from the main checkout. */
async function goneOf(params: { stranded: StrandedLot; testCase: string }) {
	const result = await retire({
		cwd: params.stranded.lot.start.repository,
		words: retireWordsOf({ stranded: params.stranded, testCase: params.testCase }),
		now: GONE_AT,
	})
	return { exitCode: result.exitCode, lines: linesOf(result.output) }
}

/** The `retired` line of `testCase`, whatever the time of its red. */
function isRetiredLineOf(params: { testCase: string; line: string }): boolean {
	const head = fillMessage({
		template: RETIRE_LINES.retired,
		values: { case: params.testCase, redAt: '', by: RETIRE_PERSON },
	})
	return params.line.startsWith(head.slice(0, head.indexOf('(red ')))
}

describe('lot gone over a case that left the change', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('R-1: the case of a deleted new file → exit 0, a retired line', async () => {
		const stranded = await newFileDeletedLotOf()

		const gone = await goneOf({ stranded, testCase: NEW_LABEL })

		expect({
			exitCode: gone.exitCode,
			retired: gone.lines.some((line) => isRetiredLineOf({ testCase: NEW_LABEL, line })),
		}).toEqual({ exitCode: 0, retired: true })
	})

	it('R-2: the case of a restored file → exit 0, a retired line', async () => {
		const stranded = await restoredLotOf()

		const gone = await goneOf({ stranded, testCase: A4_LABEL })

		expect({
			exitCode: gone.exitCode,
			retired: gone.lines.some((line) => isRetiredLineOf({ testCase: A4_LABEL, line })),
		}).toEqual({ exitCode: 0, retired: true })
	})

	it('R-3: the case still in a changed file → refused stillListed, the text says left the file or the change', async () => {
		const stranded = await restoredLotOf()
		writeFiles({
			root: stranded.lot.worktree,
			files: { [RETIRE_FILE]: retireTestOf([A4_CALL]) },
		})

		const gone = await goneOf({ stranded, testCase: A4_LABEL })

		const printed = fillMessage({ template: RETIRE_LINES.stillListed, values: { case: A4_LABEL } })
		expect({
			refused: gone.exitCode !== 0,
			printed: gone.lines.filter((line) => line === printed),
			newText: printed.endsWith(
				'a red is retired only when its case left the file or the change; when its red no longer stands for the case, a person voids it with lot voided',
			),
		}).toEqual({ refused: true, printed: [printed], newText: true })
	})
})
