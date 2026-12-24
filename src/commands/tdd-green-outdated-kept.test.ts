/**
 * `tdd green` and the reds no freeze outdated (design RDB-1a D4, step 3 rows 3.4-3.8): a helper put back to its frozen
 * hash, a green an older judge wrote over a freeze, a green refused then earned, the red → green → refreeze → green
 * flow, and the dependency chain the outdating reads: a freeze of a transitive helper outdates, one of a file the case
 * never imports does not.
 */
import {
	CHAIN_HELPER,
	DIFFERENCE_EXPECTATION,
	DIFFERENCE_ID,
	DIFFERENCE_IMPORT,
	DIFFERENCE_TITLE,
	HELPER_WITH_DIFFERENCE,
	KEPT_AROUND_DETAIL,
	KEPT_DETAIL,
	SUM_PAST_FOUR,
	UNRELATED_EDITED_TEXT,
	UNRELATED_FILE,
	UNRELATED_TEXT,
	VALUES_FILE,
	VALUES_TOTAL_FOUR,
	VALUES_TOTAL_FOUR_EDITED,
} from '../../test/red-b-green.constants.ts'
import {
	freezeAtStep,
	gateTddStepPassesIn,
	greenLineOf,
	greenSummaryLineOf,
	greenSummaryOf,
	olderJudgeGreenOf,
	redOutdatedLineOf,
	statusOf,
} from '../../test/red-b-green.ts'
import {
	caseLineOf,
	nothingFrozenSummaryOf,
	receiptsOfCase,
	statusLineOf,
	testCodeChangedLineOf,
} from '../../test/red-b-lot-lines.ts'
import {
	HELPER_FILE,
	HELPER_TOTAL_FOUR,
	HELPER_TOTAL_THREE,
	SUM_CASE_ID,
	SUM_CASE_TITLE,
	SUM_TEST_FILE,
} from '../../test/red-b-lot.constants.ts'
import { redBLotAt, redBTestTextOf } from '../../test/red-b-lot.ts'
import { HELPER_EDITED, SUM_PLUS_ONE } from '../../test/red-b-outdated.constants.ts'
import { greenAtStep, redAtStep, summaryLineOf } from '../../test/red-b-outdated.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RedBFile } from '../../test/red-b-lot.types.ts'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const STILL_FAILS_LINE = statusLineOf({
	label: 'refused',
	id: SUM_CASE_ID,
	detail: 'still fails: assertion: expected 3 to be 4 // Object.is equality',
})

describe('tdd green: no freeze outdated the red', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('3.4 the helper refactored, refused, then put back to its frozen hash → kept at red with no receipt, then green (G4)', async () => {
		const { root, lot } = await redBLotAt({ phase: 2, sumAtPhase2: SUM_PLUS_ONE })
		writeFiles({ root, files: { [HELPER_FILE]: HELPER_EDITED } })
		const refactored = await redAtStep({ root, step: 1 })
		const receiptsBefore = receiptsOfCase({ root, id: SUM_CASE_ID }).length
		writeFiles({ root, files: { [HELPER_FILE]: HELPER_TOTAL_FOUR } })

		const putBack = await redAtStep({ root, step: 2 })
		const receiptsAfterKept = receiptsOfCase({ root, id: SUM_CASE_ID }).length
		const green = await greenAtStep({ root, step: 3 })

		expect({
			refactoredLine: caseLineOf({ output: refactored.output, id: SUM_CASE_ID }),
			refactoredSummary: summaryLineOf(refactored.output),
			putBackLine: caseLineOf({ output: putBack.output, id: SUM_CASE_ID }),
			receiptsAfterKept,
			greenExitCode: green.exitCode,
			greenLine: caseLineOf({ output: green.output, id: SUM_CASE_ID }),
		}).toEqual({
			refactoredLine: testCodeChangedLineOf({
				id: SUM_CASE_ID,
				files: [HELPER_FILE],
				lot: lot.name,
			}),
			refactoredSummary: nothingFrozenSummaryOf(1),
			putBackLine: statusLineOf({ label: 'kept', id: SUM_CASE_ID, detail: KEPT_DETAIL }),
			receiptsAfterKept: receiptsBefore,
			greenExitCode: 0,
			greenLine: greenLineOf(SUM_CASE_ID),
		})
	})

	it('3.5 a green an older judge wrote over a freeze (red, freeze of the helper, green) → status green, the gate passes, tdd green says green (G7)', async () => {
		const { root } = await redBLotAt({ phase: 3 })
		olderJudgeGreenOf({
			root,
			id: SUM_CASE_ID,
			freezeStep: 1,
			greenStep: 2,
			files: [SUM_TEST_FILE, HELPER_FILE],
		})

		const status = await statusOf(root)
		const gatePasses = await gateTddStepPassesIn(root)
		const green = await greenAtStep({ root, step: 3 })

		expect({
			statusLine: status.output.split('\n').find((line) => line.includes(SUM_CASE_ID)),
			gatePasses,
			greenExitCode: green.exitCode,
			greenLine: caseLineOf({ output: green.output, id: SUM_CASE_ID }),
		}).toEqual({
			statusLine: expect.stringMatching(new RegExp(`^green {2}${SUM_CASE_ID}`)),
			gatePasses: true,
			greenExitCode: 0,
			greenLine: greenLineOf(SUM_CASE_ID),
		})
	})

	it('3.6 a green refused because the case still fails, then production fixed with no freeze between → green', async () => {
		const { root } = await redBLotAt({ phase: 2 })

		const refused = await greenAtStep({ root, step: 1 })
		writeFiles({ root, files: { 'src/sum.ts': SUM_PLUS_ONE } })
		const green = await greenAtStep({ root, step: 2 })

		expect({
			refusedLine: caseLineOf({ output: refused.output, id: SUM_CASE_ID }),
			greenExitCode: green.exitCode,
			greenLine: caseLineOf({ output: green.output, id: SUM_CASE_ID }),
		}).toEqual({
			refusedLine: STILL_FAILS_LINE,
			greenExitCode: 0,
			greenLine: greenLineOf(SUM_CASE_ID),
		})
	})

	it('3.7 red → green → a second case and a helper extension, a red run refreezes → the first case kept, both green, status green (G6)', async () => {
		const { root } = await redBLotAt({
			phase: 2,
			headFiles: { [HELPER_FILE]: HELPER_TOTAL_THREE },
		})
		await greenAtStep({ root, step: 1 })
		const extended: RedBFile = {
			file: SUM_TEST_FILE,
			imports: [DIFFERENCE_IMPORT],
			cases: [
				{ title: SUM_CASE_TITLE },
				{ title: DIFFERENCE_TITLE, expectation: DIFFERENCE_EXPECTATION },
			],
		}
		writeFiles({
			root,
			files: {
				[SUM_TEST_FILE]: redBTestTextOf(extended),
				[HELPER_FILE]: HELPER_WITH_DIFFERENCE,
			},
		})

		const red = await redAtStep({ root, step: 2 })
		writeFiles({ root, files: { 'src/sum.ts': SUM_PAST_FOUR } })
		const green = await greenAtStep({ root, step: 3 })
		const status = await statusOf(root)

		expect({
			firstKept: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
			greenExitCode: green.exitCode,
			greenSummary: greenSummaryLineOf(green.output),
			statusLines: status.output
				.split('\n')
				.filter((line) => line.includes(SUM_CASE_ID) || line.includes(DIFFERENCE_ID))
				.map((line) => line.slice(0, 5)),
		}).toEqual({
			firstKept: statusLineOf({ label: 'kept', id: SUM_CASE_ID, detail: KEPT_AROUND_DETAIL }),
			greenExitCode: 0,
			greenSummary: greenSummaryOf({ green: 2, refused: 0 }),
			statusLines: ['green', 'green'],
		})
	})
})

type ChainRow = {
	row: string
	/** The files the sibling's freeze names, written to disk first (name → text). */
	frozen: Record<string, string>
	/** The case's line of the green run, for the lot of the run. */
	line: (lot: string) => string
}

const CHAIN_ROWS: ChainRow[] = [
	{
		row: '3.8 a sibling froze the helper’s own helper at a new hash → refused naming it',
		frozen: { [VALUES_FILE]: VALUES_TOTAL_FOUR_EDITED },
		line: (lot) => redOutdatedLineOf({ id: SUM_CASE_ID, step: 1, files: [VALUES_FILE], lot }),
	},
	{
		row: '3.8 a sibling froze a file the case never imports → green',
		frozen: { [UNRELATED_FILE]: UNRELATED_EDITED_TEXT },
		line: () => greenLineOf(SUM_CASE_ID),
	},
]

describe('tdd green: the dependencies of the case', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(CHAIN_ROWS)('$row', async ({ frozen, line }) => {
		const { root, lot } = await redBLotAt({
			phase: 2,
			sumAtPhase2: SUM_PLUS_ONE,
			headFiles: {
				[HELPER_FILE]: CHAIN_HELPER,
				[VALUES_FILE]: VALUES_TOTAL_FOUR,
				[UNRELATED_FILE]: UNRELATED_TEXT,
			},
		})
		writeFiles({ root, files: frozen })
		freezeAtStep({
			root,
			step: 1,
			files: [SUM_TEST_FILE, HELPER_FILE, VALUES_FILE, UNRELATED_FILE],
		})

		const green = await greenAtStep({ root, step: 2 })

		expect(caseLineOf({ output: green.output, id: SUM_CASE_ID })).toBe(line(lot.name))
	})
})
