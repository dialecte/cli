/**
 * `tdd green` and a red a sibling's red run outdated (design RDB-1a D4, step 3 rows 3.1-3.3 and 3.9): the case whose
 * red the freeze outran is refused naming the files and the route, its siblings go green, and a corrected red
 * on the base finishes it.
 */
import {
	BELOW_FOUR_ON_BASE,
	HELPER_SIX_MINUS_SUM,
	NEW_CASE_ID,
	THREE_CASE_FILE,
	HELPER_ONLY_FILE,
} from '../../test/red-b-green.constants.ts'
import {
	greenLineOf,
	greenSummaryLineOf,
	greenSummaryOf,
	redOutdatedLineOf,
} from '../../test/red-b-green.ts'
import { caseLineOf, redOnBaseLineOf } from '../../test/red-b-lot-lines.ts'
import {
	HELPER_FILE,
	OBJECT_IS_SUFFIX,
	SUM_CASE_ID,
	SUM_RIGHT,
	SUM_TEST_FILE,
	SUM_WRONG,
} from '../../test/red-b-lot.constants.ts'
import { redBLotAt, redBLotRevised, redBTestTextOf } from '../../test/red-b-lot.ts'
import { BELOW_FOUR_ID, TWO_CASE_FILE } from '../../test/red-b-outdated.constants.ts'
import {
	frozenSummaryOf,
	greenAtStep,
	redAtStep,
	summaryLineOf,
	twoCaseLotRevised,
} from '../../test/red-b-outdated.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('tdd green: a red outdated by a sibling', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('3.1 a sibling red on the base froze the helper after the other’s red → the sibling is green, the other refused RED_OUTDATED (G2)', async () => {
		const { root, lot } = await twoCaseLotRevised()
		await redAtStep({ root, step: 1 })

		const green = await greenAtStep({ root, step: 2 })

		expect({
			exitCode: green.exitCode,
			first: caseLineOf({ output: green.output, id: SUM_CASE_ID }),
			second: caseLineOf({ output: green.output, id: BELOW_FOUR_ID }),
			summary: greenSummaryLineOf(green.output),
		}).toEqual({
			exitCode: 1,
			first: greenLineOf(SUM_CASE_ID),
			second: redOutdatedLineOf({
				id: BELOW_FOUR_ID,
				step: 1,
				files: [HELPER_FILE],
				lot: lot.name,
			}),
			summary: greenSummaryOf({ green: 1, refused: 1 }),
		})
	})

	it('3.2 a new case red at head froze the file and the helper while an older case was refused → green refuses the older one (the hole)', async () => {
		const { root, lot } = await redBLotAt({
			phase: 3,
			files: [HELPER_ONLY_FILE],
			sumAtPhase2: SUM_WRONG,
			phase3Files: { [SUM_TEST_FILE]: redBTestTextOf(TWO_CASE_FILE) },
		})
		await redAtStep({ root, step: 1 })
		writeFiles({ root, files: { 'src/sum.ts': SUM_RIGHT } })

		const green = await greenAtStep({ root, step: 2 })

		expect({
			exitCode: green.exitCode,
			newCase: caseLineOf({ output: green.output, id: SUM_CASE_ID }),
			olderCase: caseLineOf({ output: green.output, id: BELOW_FOUR_ID }),
		}).toEqual({
			exitCode: 1,
			newCase: greenLineOf(SUM_CASE_ID),
			olderCase: redOutdatedLineOf({
				id: BELOW_FOUR_ID,
				step: 1,
				files: [SUM_TEST_FILE, HELPER_FILE],
				lot: lot.name,
			}),
		})
	})

	it('3.3 the outdated case judged on the base again, red there → its new red freezes with its own run and green finishes it (G3)', async () => {
		const { root } = await twoCaseLotRevised()
		await redAtStep({ root, step: 1 })
		await greenAtStep({ root, step: 2 })
		writeFiles({ root, files: { [HELPER_FILE]: HELPER_SIX_MINUS_SUM } })

		const red = await redAtStep({ root, step: 3 })
		const green = await greenAtStep({ root, step: 4 })

		expect({
			redLine: caseLineOf({ output: red.output, id: BELOW_FOUR_ID }),
			greenExitCode: green.exitCode,
			greenLine: caseLineOf({ output: green.output, id: BELOW_FOUR_ID }),
		}).toEqual({
			redLine: redOnBaseLineOf({
				id: BELOW_FOUR_ID,
				detail: `${BELOW_FOUR_ON_BASE}${OBJECT_IS_SUFFIX}`,
			}),
			greenExitCode: 0,
			greenLine: greenLineOf(BELOW_FOUR_ID),
		})
	})

	it('3.9 three cases red at the first run, the helper changed, a file entry → two red on the base, one passing there is refused RED_OUTDATED, the two are green', async () => {
		const { root, lot } = await redBLotRevised({
			parts: { phase: 3, files: [THREE_CASE_FILE] },
			entries: [SUM_TEST_FILE],
		})

		const red = await redAtStep({ root, step: 1 })
		const green = await greenAtStep({ root, step: 2 })

		expect({
			redSummary: summaryLineOf(red.output),
			greenExitCode: green.exitCode,
			first: caseLineOf({ output: green.output, id: SUM_CASE_ID }),
			second: caseLineOf({ output: green.output, id: NEW_CASE_ID }),
			third: caseLineOf({ output: green.output, id: BELOW_FOUR_ID }),
			greenSummary: greenSummaryLineOf(green.output),
		}).toEqual({
			redSummary: frozenSummaryOf({ red: 2, refused: 1, files: [SUM_TEST_FILE, HELPER_FILE] }),
			greenExitCode: 1,
			first: greenLineOf(SUM_CASE_ID),
			second: greenLineOf(NEW_CASE_ID),
			third: redOutdatedLineOf({
				id: BELOW_FOUR_ID,
				step: 1,
				files: [HELPER_FILE],
				lot: lot.name,
			}),
			greenSummary: greenSummaryOf({ green: 2, refused: 1 }),
		})
	})
})
