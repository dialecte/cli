/**
 * `tdd status` over a lot holding an orphaned red: it prints green's `refused` line (exit 0) and `--json` always carries
 * `unaccounted`, empty when the red is retired.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { A4_CASE } from '../../test/orphaned-reds-lot.constants.ts'
import { leftFileLineOf, refusedLinesOf } from '../../test/orphaned-reds-lot.ts'
import { A4_LABEL } from '../../test/retire-lot.constants.ts'
import { retireByHand, strandedLotOf } from '../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { linesOf } from '../lib/print/print.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The `unaccounted` key of `tdd status --json`, undefined when the key is absent. */
function unaccountedOf(output: string): unknown {
	return (JSON.parse(output) as { unaccounted?: unknown }).unaccounted
}

describe(
	'tdd status over a red whose case left its file',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('O-5: A4 red, renamed A4b and accepted, no retirement → the A4 refused line, exit 0; --json unaccounted names A4 left-file', async () => {
			const stranded = await strandedLotOf({ accepted: true })

			const status = await tddIn({ cwd: stranded.lot.worktree, argv: ['status'] })
			const json = await tddIn({ cwd: stranded.lot.worktree, argv: ['status', '--json'] })

			expect({
				exitCode: status.exitCode,
				refused: refusedLinesOf(linesOf(status.output)),
				unaccounted: unaccountedOf(json.output),
			}).toEqual({
				exitCode: 0,
				refused: [leftFileLineOf(A4_LABEL)],
				unaccounted: [{ testCase: A4_CASE, reason: 'left-file' }],
			})
		})

		it('O-6: O-5 with A4 retired by hand → no refused line; --json unaccounted is an empty list', async () => {
			const stranded = await strandedLotOf({ accepted: true })
			retireByHand({ stranded })

			const status = await tddIn({ cwd: stranded.lot.worktree, argv: ['status'] })
			const json = await tddIn({ cwd: stranded.lot.worktree, argv: ['status', '--json'] })

			expect({
				refused: refusedLinesOf(linesOf(status.output)),
				unaccounted: unaccountedOf(json.output),
			}).toEqual({ refused: [], unaccounted: [] })
		})
	},
)
