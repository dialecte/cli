import {
	A4_AGAIN_RED_AT,
	A4_LABEL,
	A4_LATER_RECEIPT_AT,
	A4_RED_AT,
	RETIRE_AGAIN_AT,
	RETIRE_PERSON,
} from '../../test/retire-lot.constants.ts'
/**
 * `lot gone <case> <reason> --by <who> --lot <lot>` run by a person from the main checkout retires the red of a case
 * that left its test file: one `retired` line in the lot store's `retirements.jsonl` naming the red, the cut, who, why
 * and when; the ledger and the lot file are never rewritten. A case put back with a new red and dropped again is
 * retired again, the cut later.
 */
import {
	addEarlierEntryLaterReceipt,
	dropA4,
	putBackA4,
	retire,
	retireA4,
	retireWordsOf,
	retirementLineOf,
	stateOf,
	strandedLotOf,
} from '../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { linesOf } from '../lib/print/print.ts'
import { RETIRE_LINES } from './lot-retire.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The success line a retirement of A4 prints, filled from its red's time. */
function retiredLineOf(params: { redAt: unknown }): string {
	return fillMessage({
		template: RETIRE_LINES.retired,
		values: { case: A4_LABEL, redAt: String(params.redAt), by: RETIRE_PERSON },
	})
}

/** What a row saw and what it must have seen. */
type Seen = { observed: unknown; expected: unknown }

describe(
	'lot gone <case> <reason> --by <who> --lot <lot>: a person retires the red of a case that left its file',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{
				row: 'V1: orphaned A4 red, A4b accepted → exit 0, one retired line (red, cut, who, why, when); ledger and lot file bytes unchanged',
				run: async (): Promise<Seen> => {
					const stranded = await strandedLotOf({ accepted: true })
					const before = stateOf({ stranded })
					const line = retirementLineOf()
					const result = await retireA4({ stranded })
					const after = stateOf({ stranded })
					const printed = retiredLineOf({ redAt: line.redAt })
					return {
						observed: {
							exitCode: result.exitCode,
							printed: linesOf(result.output).filter((shown) => shown === printed),
							retirements: after.retirements,
							ledgerUnchanged: after.ledger === before.ledger,
							lotFileUnchanged: after.lotFile === before.lotFile,
						},
						expected: {
							exitCode: 0,
							printed: [printed],
							retirements: [{ ...line, judge: expect.any(Object) }],
							ledgerUnchanged: true,
							lotFileUnchanged: true,
						},
					}
				},
			},
			{
				row: "V-cut: a later non-red receipt of A4 sits before its red in the ledger → exit 0, redAt is the red's time, through the largest receipt time",
				run: async (): Promise<Seen> => {
					const stranded = await strandedLotOf({ accepted: false })
					addEarlierEntryLaterReceipt({ stranded, at: A4_LATER_RECEIPT_AT })
					const result = await retireA4({ stranded })
					return {
						observed: {
							exitCode: result.exitCode,
							retirements: stateOf({ stranded }).retirements,
						},
						expected: {
							exitCode: 0,
							retirements: [
								{
									...retirementLineOf({ redAt: A4_RED_AT, through: A4_LATER_RECEIPT_AT }),
									judge: expect.any(Object),
								},
							],
						},
					}
				},
			},
			{
				row: 'V10: retired, A4 put back under its old name with a new red, dropped again, retired again → exit 0 twice, two lines, the second cut later',
				run: async (): Promise<Seen> => {
					const stranded = await strandedLotOf({ accepted: true })
					const firstLine = retirementLineOf()
					const first = await retireA4({ stranded })
					await putBackA4({ stranded })
					dropA4({ stranded })
					const second = await retire({
						cwd: stranded.lot.start.repository,
						words: retireWordsOf({ stranded }),
						now: RETIRE_AGAIN_AT,
					})
					const { retirements } = stateOf({ stranded })
					return {
						observed: {
							exitCodes: [first.exitCode, second.exitCode],
							retirements,
							secondCutIsLater: String(retirements[1]?.through) > String(retirements[0]?.through),
						},
						expected: {
							exitCodes: [0, 0],
							retirements: [
								{ ...firstLine, judge: expect.any(Object) },
								{
									...firstLine,
									judge: expect.any(Object),
									redAt: A4_AGAIN_RED_AT.toISOString(),
									through: A4_AGAIN_RED_AT.toISOString(),
									at: RETIRE_AGAIN_AT.toISOString(),
								},
							],
							secondCutIsLater: true,
						},
					}
				},
			},
		])('$row', async ({ run }) => {
			const { observed, expected } = await run()
			expect(observed).toEqual(expected)
		})
	},
)
