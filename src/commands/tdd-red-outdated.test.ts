/**
 * `tdd red` and a red outdated by a sibling's freeze (design RDB-1a D1 J14b/J14c, J10; step 2 rows 2.5, 2.7-2.9): a
 * case that stays refused on the base is judged there again at the next red run, without its entry it is refused
 * naming the files the freeze changed, and a case with a green before its last red is judged by no file entry.
 */
import {
	caseLineOf,
	filled,
	quotedCase,
	receiptsOfCase,
	statusLineOf,
	testCodeChangedLineOf,
} from '../../test/red-b-lot-lines.ts'
import {
	HELPER_FILE,
	HELPER_REVISION_REASON,
	PASSES_ON_BASE_PIN,
	SUM_CASE_ID,
	SUM_TEST_FILE,
} from '../../test/red-b-lot.constants.ts'
import {
	AFTER_GREEN_PIN,
	AFTER_GREEN_REASON,
	BELOW_FOUR_ID,
} from '../../test/red-b-outdated.constants.ts'
import {
	frozenSummaryOf,
	redAtStep,
	redGreenRedThenHelperEdited,
	removeRevision,
	summaryLineOf,
	twoCaseLotRevised,
} from '../../test/red-b-outdated.ts'
import { reviseInStation } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const BELOW_FOUR_REFUSED = statusLineOf({
	label: 'refused',
	id: BELOW_FOUR_ID,
	detail: PASSES_ON_BASE_PIN,
})

describe(
	'tdd red: a case whose red a sibling’s freeze outdated',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('2.5 one case red on the base, one passing there → one red and one refused, then the refused one is judged on the base again (J14b)', async () => {
			const { root } = await twoCaseLotRevised()

			const first = await redAtStep({ root, step: 1 })
			const second = await redAtStep({ root, step: 2 })

			expect({
				summary: summaryLineOf(first.output),
				firstLine: caseLineOf({ output: first.output, id: BELOW_FOUR_ID }),
				secondLine: caseLineOf({ output: second.output, id: BELOW_FOUR_ID }),
				kept: second.output
					.split('\n')
					.filter((line) => line.startsWith('kept') && line.includes(BELOW_FOUR_ID)),
			}).toEqual({
				summary: frozenSummaryOf({ red: 1, refused: 1, files: [SUM_TEST_FILE, HELPER_FILE] }),
				firstLine: BELOW_FOUR_REFUSED,
				secondLine: BELOW_FOUR_REFUSED,
				kept: [],
			})
		})

		it('2.9 the same state with the entry removed → the refused case is refused naming the helper the freeze changed (J14c)', async () => {
			const { root, lot } = await twoCaseLotRevised()
			await redAtStep({ root, step: 1 })
			await removeRevision({ root, entry: HELPER_FILE })

			const red = await redAtStep({ root, step: 2 })

			expect(caseLineOf({ output: red.output, id: BELOW_FOUR_ID })).toBe(
				testCodeChangedLineOf({ id: BELOW_FOUR_ID, files: [HELPER_FILE], lot: lot.name }),
			)
		})
	},
)

type AfterGreenRow = { row: string; entries: string[] }

const AFTER_GREEN_ROWS: AfterGreenRow[] = [
	{ row: '2.7 a file entry on the test file', entries: [SUM_TEST_FILE] },
	{ row: '2.8 no entry (the refusal does not depend on one)', entries: [] },
]

describe(
	'tdd red: a case with a green before its last red and test code changed since',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(AFTER_GREEN_ROWS)(
			'$row → refused, naming the exact lot revised command (J10)',
			async ({ entries }) => {
				const lot = await redGreenRedThenHelperEdited()
				await reviseInStation({
					root: lot.root,
					lot: lot.lot,
					entries: entries.map((entry) => ({ case: entry, reason: HELPER_REVISION_REASON })),
				})

				const red = await redAtStep({ root: lot.root, step: 3 })

				expect({
					exitCode: red.exitCode,
					line: caseLineOf({ output: red.output, id: SUM_CASE_ID }),
					reason: receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).at(-1)?.reason,
				}).toEqual({
					exitCode: 1,
					line: statusLineOf({
						label: 'refused',
						id: SUM_CASE_ID,
						detail: filled(AFTER_GREEN_PIN, {
							files: HELPER_FILE,
							lot: lot.lot.name,
							quoted: quotedCase(SUM_CASE_ID),
						}),
					}),
					reason: AFTER_GREEN_REASON,
				})
			},
		)
	},
)
