/**
 * `tdd status` of a case put back under a retired name with its first body: its receipts are all retired, so the line
 * of its skipped receipts says so.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { readdedLotOf } from '../../test/retire-lot-readded.ts'
import { A4_LABEL } from '../../test/retire-lot.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { linesOf } from '../lib/print/print.ts'
import { RETIRED_SKIP_REASON } from '../lib/tdd/retired-reds.constants.ts'
import { SKIPPED_RECEIPTS_LABEL } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'tdd status with the retirements of the lot store',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{
				row: 'T1: the re-added A4 (same body), every receipt retired → its skipped line ends (retired)',
				endsWithReason: [true],
			},
		])('$row', async ({ endsWithReason }) => {
			const stranded = await readdedLotOf({ accepted: true })

			const status = await tddIn({ cwd: stranded.lot.worktree, argv: ['status'] })

			expect(
				linesOf(status.output)
					.filter((line) => line.startsWith(`${SKIPPED_RECEIPTS_LABEL}  ${A4_LABEL}  `))
					.map((line) => line.endsWith(`(${RETIRED_SKIP_REASON})`)),
			).toEqual(endsWithReason)
		})
	},
)
