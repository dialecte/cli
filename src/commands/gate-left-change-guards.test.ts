import { LEFT_CHANGE_PREFIX } from '../../test/left-change-lot.constants.ts'
import {
	freshLotAfterRedAndGreenOf,
	newFileDeletedThenRecreatedLotOf,
	newFileRedLotOf,
	unreadableLedgerLotOf,
} from '../../test/left-change-lot.ts'
import {
	rebasedOntoOtherFileDeletedLotOf,
	rebasedOntoOtherFileEditLotOf,
} from '../../test/left-change-rebased-lot.ts'
import { gateStepOf, refusedLinesOf } from '../../test/orphaned-reds-lot.ts'
import { A4_LABEL } from '../../test/retire-lot.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
/**
 * Guards of the left-change rule: lots it must not refuse (a base that moved on beside the lot, a file deleted then
 * written again) and the ledger's own reads (unreadable, empty at a fresh start). They hold on the code before it.
 */
import { readLedger } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'the gate tdd step over lots the left-change rule must leave alone',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('G-13: a lot whose ledger cannot be read → the gate step fails with the ledger failure', async () => {
			const stranded = await unreadableLedgerLotOf()
			const ledger = readLedger(stranded.lot.worktree)

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				failure:
					'failure' in ledger && [step.reason, ...step.lines].join('\n').includes(ledger.failure),
			}).toEqual({ status: 'failed', failure: true })
		})

		it('G-14: a reopened lot, the base branch edited another file, rebased → the red is still owed as any red, no refused line', async () => {
			const stranded = await rebasedOntoOtherFileEditLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				refused: refusedLinesOf(step.lines),
				redLines: step.lines.filter((line) => line.includes(A4_LABEL)).length,
			}).toEqual({ status: 'failed', refused: [], redLines: 1 })
		})

		it('G-15: a reopened lot, the base branch deleted a test file the lot never touched, rebased → the red is still owed as any red, no refused line', async () => {
			const stranded = await rebasedOntoOtherFileDeletedLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				refused: refusedLinesOf(step.lines),
				redLines: step.lines.filter((line) => line.includes(A4_LABEL)).length,
			}).toEqual({ status: 'failed', refused: [], redLines: 1 })
		})

		it('G-18: a new file red, deleted, then written again → listed again with the reasons of a file never deleted, no left-change', async () => {
			const recreated = await newFileDeletedThenRecreatedLotOf()
			const untouched = await newFileRedLotOf()

			const recreatedStep = await gateStepOf({ root: recreated.lot.worktree })
			const untouchedStep = await gateStepOf({ root: untouched.lot.worktree })

			expect({
				same: refusedLinesOf(recreatedStep.lines),
				leftChange: refusedLinesOf(recreatedStep.lines).some((line) =>
					line.includes(LEFT_CHANGE_PREFIX),
				),
				status: recreatedStep.status,
			}).toEqual({
				same: refusedLinesOf(untouchedStep.lines),
				leftChange: false,
				status: untouchedStep.status,
			})
		})

		it('G-21: a lot started fresh after another lot ran a red and a green → its ledger is empty', async () => {
			const stranded = await freshLotAfterRedAndGreenOf()

			const fresh = readLedger(stranded.lot.worktree)
			const earlier = readLedger(stranded.lot.source.worktree)

			expect({
				fresh: 'entries' in fresh && fresh.entries.length,
				earlierHoldsReceipts: 'entries' in earlier && earlier.entries.length > 0,
			}).toEqual({ fresh: 0, earlierHoldsReceipts: true })
		})
	},
)
