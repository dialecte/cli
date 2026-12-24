/**
 * What a covered red run freezes and which entries it uses (design RDB-1a D3, D5; step 2 rows 2.2-2.4 and 2.6): a red
 * on the base freezes the file and the helper without a `revised` mark, the entries it judged count as used at the
 * gate, and a helper whose only dependent ends refused stays unfrozen, so `tdd green` refuses the run naming it.
 */
import {
	caseLineOf,
	nothingFrozenSummaryOf,
	redOnBaseLineOf,
	statusLineOf,
} from '../../test/red-b-lot-lines.ts'
import { filled } from '../../test/red-b-lot-lines.ts'
import {
	HELPER_FILE,
	PASSES_ON_BASE_PIN,
	SUM_CASE_ID,
	SUM_TEST_FILE,
} from '../../test/red-b-lot.constants.ts'
import { redBLotRevised } from '../../test/red-b-lot.ts'
import {
	GREEN_HELPER_POINTER,
	GREEN_HELPER_REFUSAL,
	HELPER_READS_SUM,
} from '../../test/red-b-outdated.constants.ts'
import {
	frozenSummaryOf,
	greenAtStep,
	lastFreezeOf,
	redAtStep,
	summaryLineOf,
	unusedRevisedLinesOf,
} from '../../test/red-b-outdated.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const RED_AND_FROZEN = frozenSummaryOf({
	red: 1,
	refused: 0,
	files: [SUM_TEST_FILE, HELPER_FILE],
})

describe('tdd red: what a red on the base freezes', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('2.2 a file entry on the test file, red on the base → the file and the helper frozen, the freeze without a revised member', async () => {
		const { root } = await redBLotRevised({ parts: { phase: 3 }, entries: [SUM_TEST_FILE] })

		const red = await redAtStep({ root, step: 1 })
		const freeze = lastFreezeOf(root)

		expect({
			line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
			summary: summaryLineOf(red.output),
			frozen: Object.keys(freeze?.files ?? {}).sort(),
			revised: freeze?.revised,
		}).toEqual({
			line: redOnBaseLineOf({ id: SUM_CASE_ID }),
			summary: RED_AND_FROZEN,
			frozen: [SUM_TEST_FILE, HELPER_FILE],
			revised: undefined,
		})
	})

	it('2.3 an entry on the helper, red on the base → the same summary and no revised line for the helper', async () => {
		const { root } = await redBLotRevised({ parts: { phase: 3 }, entries: [HELPER_FILE] })

		const red = await redAtStep({ root, step: 1 })

		expect({
			summary: summaryLineOf(red.output),
			helperLines: red.output
				.split('\n')
				.filter((line) => line.startsWith(`revised  ${HELPER_FILE}`)),
		}).toEqual({ summary: RED_AND_FROZEN, helperLines: [] })
	})
})

describe('the gate: entries a red on the base used', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each([
		{ row: '2.4 the entry names the helper', entry: HELPER_FILE },
		{ row: '2.4 the entry names the test file', entry: SUM_TEST_FILE },
	])('$row → no unused revised entry line after the red and its green', async ({ entry }) => {
		const { root } = await redBLotRevised({ parts: { phase: 3 }, entries: [entry] })
		await redAtStep({ root, step: 1 })
		await greenAtStep({ root, step: 2 })

		const lines = await unusedRevisedLinesOf(root)

		expect(lines).toEqual([])
	})
})

describe('tdd green: a helper no red froze', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('2.6 the only dependent case passes on the base too → nothing frozen, then green refuses the run naming the helper (D5)', async () => {
		const { root } = await redBLotRevised({
			parts: { phase: 3, helperAtPhase3: HELPER_READS_SUM },
			entries: [HELPER_FILE],
		})

		const red = await redAtStep({ root, step: 1 })
		const green = await greenAtStep({ root, step: 2 })

		expect({
			redLine: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
			redSummary: summaryLineOf(red.output),
			greenExitCode: green.exitCode,
			greenLines: green.output.split('\n').filter(Boolean),
		}).toEqual({
			redLine: statusLineOf({ label: 'refused', id: SUM_CASE_ID, detail: PASSES_ON_BASE_PIN }),
			redSummary: nothingFrozenSummaryOf(1),
			greenExitCode: 1,
			greenLines: [filled(GREEN_HELPER_REFUSAL, { helper: HELPER_FILE }), GREEN_HELPER_POINTER],
		})
	})
})
