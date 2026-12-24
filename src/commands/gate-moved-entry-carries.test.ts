/**
 * The gate's tdd step over a `lot moved` entry that carries its source's red: no `unused moved entry` note, no
 * not-needed advice, no refusal.
 */
import {
	unusedMovedNotesOf,
	movedFileCarriedLotOf,
	movedNotNeededLinesOf,
} from '../../test/left-change-moved-lot.ts'
import { movedPairedBytesKeptLotOf } from '../../test/left-change-moved-uses-lot.ts'
import { gateStepOf, refusedLinesOf } from '../../test/orphaned-reds-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('a moved entry that carries its source red', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('M-4: lot moved A→B, the red carried to B → the gate prints no unused moved entry note and no refusal', async () => {
		const stranded = await movedFileCarriedLotOf()

		const step = await gateStepOf({ root: stranded.lot.worktree })

		expect({
			notes: unusedMovedNotesOf(step.lines),
			refused: refusedLinesOf(step.lines),
		}).toEqual({ notes: [], refused: [] })
	})

	it('M-7: an R100 file move with a lot moved entry and a red on the source → carries: no refusal, no note, no not-needed advice', async () => {
		const stranded = await movedPairedBytesKeptLotOf()

		const step = await gateStepOf({ root: stranded.lot.worktree })

		expect({
			refused: refusedLinesOf(step.lines),
			notes: unusedMovedNotesOf(step.lines),
			advice: movedNotNeededLinesOf(step.lines),
		}).toEqual({ refused: [], notes: [], advice: [] })
	})
})
