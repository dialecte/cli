/**
 * The gate's tdd step over a red-receipted test file that did not leave the change, or whose red is carried: a file
 * equal to the base and to its red's last freeze (the base took the lot's change), and a red a person retired with
 * `lot gone`. Neither is refused.
 */
import { GONE_AT, NEW_LABEL } from '../../test/left-change-lot.constants.ts'
import { newFileDeletedLotOf } from '../../test/left-change-lot.ts'
import { rebasedOntoItsOwnChangeLotOf } from '../../test/left-change-rebased-lot.ts'
import { gateStepOf, refusedLinesOf } from '../../test/orphaned-reds-lot.ts'
import { retire, retireWordsOf } from '../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'the gate tdd step over a red that is not refused',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('G-8: a file equal to the base and to its red as frozen (rebased onto a base holding it) → passed, no refused line', async () => {
			const stranded = await rebasedOntoItsOwnChangeLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({ status: step.status, refused: refusedLinesOf(step.lines) }).toEqual({
				status: 'passed',
				refused: [],
			})
		})

		it('G-9: a new file red then deleted, its red retired by lot gone → the retirement is recorded, passed, no refused line', async () => {
			const stranded = await newFileDeletedLotOf()

			const retired = await retire({
				cwd: stranded.lot.start.repository,
				words: retireWordsOf({ stranded, testCase: NEW_LABEL }),
				now: GONE_AT,
			})
			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				retiredExitCode: retired.exitCode,
				status: step.status,
				refused: refusedLinesOf(step.lines),
			}).toEqual({ retiredExitCode: 0, status: 'passed', refused: [] })
		})
	},
)
