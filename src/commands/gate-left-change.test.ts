/**
 * The gate's tdd step over a red-receipted test file that left the lot's change (deleted whole, or restored to the
 * base's text): it fails with one `refused` line per red case, the text naming both routes (`lot moved`, `lot gone`).
 */
import { NEW_LABEL } from '../../test/left-change-lot.constants.ts'
import {
	baseFileDeletedLotOf,
	baseFileGlobbedOutLotOf,
	expectedRefusalsOf,
	leftChangeRefusalsOf,
	newFileAcceptedThenDeletedLotOf,
	newFileDeletedBesideChangedFileLotOf,
	newFileDeletedLotOf,
	newFileGlobbedOutLotOf,
	newFileGreenThenDeletedLotOf,
	newFileRenamedLotOf,
	restoredLotOf,
} from '../../test/left-change-lot.ts'
import { conflictResolvedToBaseLotOf } from '../../test/left-change-rebased-lot.ts'
import { C_LABEL } from '../../test/orphaned-reds-lot.constants.ts'
import { gateStepOf } from '../../test/orphaned-reds-lot.ts'
import { A4_LABEL } from '../../test/retire-lot.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type GateRow = { id: string; title: string; lotOf: () => Promise<StrandedLot>; labels: string[] }

const GATE_ROWS: GateRow[] = [
	{
		id: 'G-1',
		title: 'a new test file with a red, deleted whole, nothing else',
		lotOf: () => newFileDeletedLotOf(),
		labels: [NEW_LABEL],
	},
	{
		id: 'G-5',
		title: 'a base file changed, red on a case, then restored byte for byte',
		lotOf: restoredLotOf,
		labels: [A4_LABEL],
	},
	{
		id: 'G-7',
		title: 'a base test file deleted whole after a red on a case of it',
		lotOf: baseFileDeletedLotOf,
		labels: [C_LABEL],
	},
	{
		id: 'G-10',
		title: 'a case red then green, its new file deleted',
		lotOf: newFileGreenThenDeletedLotOf,
		labels: [NEW_LABEL],
	},
	{
		id: 'G-11',
		title: 'a case red with an accepted case beside it, its new file deleted',
		lotOf: newFileAcceptedThenDeletedLotOf,
		labels: [NEW_LABEL],
	},
	{
		id: 'G-16',
		title: 'a red file renamed with no lot moved entry',
		lotOf: newFileRenamedLotOf,
		labels: [NEW_LABEL],
	},
	{
		id: 'G-17',
		title: 'a present new file the package test globs no longer match',
		lotOf: newFileGlobbedOutLotOf,
		labels: [NEW_LABEL],
	},
	{
		id: 'G-17b',
		title: 'a changed base file the package test globs no longer match',
		lotOf: baseFileGlobbedOutLotOf,
		labels: [A4_LABEL],
	},
	{
		id: 'G-23',
		title: 'a rebase conflict on a red base file resolved to the base text',
		lotOf: conflictResolvedToBaseLotOf,
		labels: [A4_LABEL],
	},
]

describe(
	'the gate tdd step over a red whose file left the change',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(GATE_ROWS)(
			'$id: $title → failed, one refused left-change line per red case, both routes named',
			async (row) => {
				const stranded = await row.lotOf()

				const step = await gateStepOf({ root: stranded.lot.worktree })

				expect({ status: step.status, refused: leftChangeRefusalsOf(step.lines) }).toEqual({
					status: 'failed',
					refused: expectedRefusalsOf(row.labels),
				})
			},
		)

		it('G-19: a new file red then deleted, another test file of the change changed beside it → failed, the deleted file refused left-change', async () => {
			const stranded = await newFileDeletedBesideChangedFileLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({ status: step.status, refused: leftChangeRefusalsOf(step.lines) }).toEqual({
				status: 'failed',
				refused: expectedRefusalsOf([NEW_LABEL]),
			})
		})

		it('P-1: two projects, a new file red in both, deleted whole → one refused line per project label', async () => {
			const stranded = await newFileDeletedLotOf({ projects: true })

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({ status: step.status, refused: leftChangeRefusalsOf(step.lines) }).toEqual({
				status: 'failed',
				refused: expectedRefusalsOf([`${NEW_LABEL} [p1]`, `${NEW_LABEL} [p2]`]),
			})
		})
	},
)
