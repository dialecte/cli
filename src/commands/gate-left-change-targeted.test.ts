/**
 * `tdd green` naming a test file over a red-receipted file that left the change: the left files are judged only when
 * the run names nothing, so a run naming another changed file prints no left-change line.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import {
	leftChangeRefusalsOf,
	newFileDeletedBesideChangedFileLotOf,
} from '../../test/left-change-lot.ts'
import { RETIRE_FILE } from '../../test/retire-lot.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { linesOf } from '../lib/print/print.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'tdd green naming a test file beside a red file that left the change',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('G-20: a new file red then deleted, `tdd green` naming another changed file → no refused left-change line', async () => {
			const stranded = await newFileDeletedBesideChangedFileLotOf()

			const green = await tddIn({ cwd: stranded.lot.worktree, argv: ['green', RETIRE_FILE] })

			expect(
				leftChangeRefusalsOf(linesOf(green.output)).filter(({ stablePrefix }) => stablePrefix),
			).toEqual([])
		})
	},
)
