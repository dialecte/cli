/**
 * The commit hook over a lot holding an orphaned red (a red whose case left its file, not retired): its tdd step fails
 * with green's `refused` line.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import { TDD_FAIL_PREFIX } from '../../test/orphaned-reds-lot.constants.ts'
import { leftFileLineOf } from '../../test/orphaned-reds-lot.ts'
import { A4_LABEL } from '../../test/retire-lot.constants.ts'
import { strandedLotOf } from '../../test/retire-lot.ts'
import { git } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { linesOf } from '../lib/print/print.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'the commit hook over a red whose case left its file',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('O-2: A4 red, renamed A4b and accepted, no retirement, tdd green run (it refuses A4), everything staged → exit 1, FAIL at tdd, the A4 refused line', async () => {
			const stranded = await strandedLotOf({ accepted: true })
			await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })
			git({ root: stranded.lot.worktree, args: ['add', '-A'] })

			const result = await runHookIn({ cwd: stranded.lot.worktree })

			const lines = linesOf(result.output)
			expect({
				exitCode: result.exitCode,
				failedAtTdd: lines.some((line) => line.startsWith(TDD_FAIL_PREFIX)),
				a4Lines: lines.filter((line) => line.includes(A4_LABEL)),
			}).toEqual({
				exitCode: 1,
				failedAtTdd: true,
				a4Lines: [leftFileLineOf(A4_LABEL)],
			})
		})
	},
)
