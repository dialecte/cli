/**
 * `lot voided <case> <reason> --by <who> --lot <lot>`: a person voids the red of a case still in its test file. One line
 * in the lot store's retirements, the ledger untouched, no receipt of the case counts any more.
 */
import {
	A4_LABEL,
	A4_RED_AT,
	RETIRE_PERSON,
	RETIRE_REASON,
} from '../../test/retire-lot.constants.ts'
import { retirementLineOf, retireWordsOf, stateOf } from '../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { A4_CASE, VOIDED_REFUSED_AT } from '../../test/voided-lot.constants.ts'
import { voidA4, voidedLotOf } from '../../test/voided-lot.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { linesOf } from '../lib/print/print.ts'
import { countingReceipts } from '../lib/tdd/counting-receipts.ts'
import { readRetiredReds } from '../lib/tdd/retired-reds.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { runLot, runLotCommand } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SUCCESS_LINE = `lot: voided the red of ${A4_LABEL} (red ${A4_RED_AT.toISOString()}, by ${RETIRE_PERSON}): never counted, not carried; run tdd red next: it proves the case again, or finds that it passes on the lot base, and lot accept can then record it; or a person accepts it (lot accept --by)`

/** The kinds of A4's receipts the read rule counts and the reasons it skips the others. */
function readingOf(stranded: StrandedLot): { counting: string[]; skipped: string[] } {
	const ledger = readLedger(stranded.lot.worktree)
	if ('failure' in ledger) throw new Error(ledger.failure)
	const { counting, skipped } = countingReceipts({
		ledger,
		testCase: A4_CASE,
		acceptances: [],
		revisions: [],
		retired: readRetiredReds({ lotFolder: stranded.lot.lotFolder, package: '' }),
	})
	return {
		counting: counting.map((receipt) => receipt.kind),
		skipped: skipped.map(({ receipt, reason }) => `${receipt.kind}: ${reason}`),
	}
}

describe('lot voided by a person', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('a listed case with a red, revised and refused since -> one retirement line through the newest receipt, the ledger untouched, no receipt counts, the success line', async () => {
		const stranded = await voidedLotOf({ revised: true })
		const before = stateOf({ stranded })

		const result = await voidA4({ stranded })

		expect({
			exitCode: result.exitCode,
			printed: linesOf(result.output),
			state: stateOf({ stranded }),
			reading: readingOf(stranded),
		}).toEqual({
			exitCode: 0,
			printed: [SUCCESS_LINE],
			state: {
				...before,
				retirements: [
					{ ...retirementLineOf({ through: VOIDED_REFUSED_AT }), judge: expect.any(Object) },
				],
			},
			reading: { counting: [], skipped: ['red: retired', 'refused: retired'] },
		})
	})

	it('through the sync entry -> exit 2, told to run through the async entry, nothing written', async () => {
		const stranded = await voidedLotOf()
		const before = stateOf({ stranded })

		const result = runLot({
			cwd: stranded.lot.start.repository,
			argv: ['voided', ...retireWordsOf({ stranded })],
			now: new Date(),
		})

		expect({
			exitCode: result.exitCode,
			output: result.output,
			state: stateOf({ stranded }),
		}).toEqual({
			exitCode: 2,
			output:
				'lot voided: it reads the cases in process; run it through runLotCommand, the async entry of dialecte lot',
			state: before,
		})
	})
})

/** Words that are not the case form: the usage answers, nothing is written. */
const USAGE_ROWS: Array<{ row: string; words: (stranded: StrandedLot) => string[] }> = [
	{ row: 'a file', words: () => ['src/dataflow/add.test.ts', RETIRE_REASON] },
	{ row: 'a glob', words: () => ['src/dataflow/*.test.ts', RETIRE_REASON] },
	{ row: '--by without --lot', words: (stranded) => retireWordsOf({ stranded, lot: false }) },
]

describe(
	'lot voided with words that are not the form',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(USAGE_ROWS)('$row -> exit 2, the usage, nothing written', async ({ words }) => {
			const stranded = await voidedLotOf()
			const before = stateOf({ stranded })

			const result = await runLotCommand({
				cwd: stranded.lot.start.repository,
				argv: ['voided', ...words(stranded)],
				isTerminal: false,
				ask: () => Promise.reject(new Error('no question expected')),
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				state: stateOf({ stranded }),
			}).toEqual({ exitCode: 2, output: renderLotUsage(), state: before })
		})
	},
)
