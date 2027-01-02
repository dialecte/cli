/**
 * The cycle of design RDB-1a end to end, one lot (step 4, rows C1-C9): the test-writer's red, the implementer's
 * refused green, the corrected helper refused whole, the refusal naming the route, the revision, the red on the lot
 * base, the green, the status and the gate, and the refusals that remain once the case is green. One lot is built
 * once and each verb runs on it in order, so the case holds every row's assertion in the order the lane meets them.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	CHANGED_AND_PASSES_DETAIL,
	CYCLE_TIMEOUT,
	EDITED_EXPECTATION,
	FIRST_RED_DETAIL,
	HELPER_TOTAL_ONE_PLUS_TWO,
	HELPER_TOTAL_TWO_PLUS_ONE,
	KEPT_AROUND_FLAG,
	RED_ON_BASE_ASSERTION,
	RED_ON_BASE_STATUS_FLAGS,
	STILL_FAILS_DETAIL,
	TEST_FILE_REVISION_REASON,
} from '../../test/red-b-cycle.constants.ts'
import {
	gateTddStepPassesIn,
	greenLineOf,
	greenSummaryLineOf,
	greenSummaryOf,
	statusOf,
} from '../../test/red-b-green.ts'
import {
	caseLineOf,
	filled,
	nothingFrozenSummaryOf,
	receiptsOfCase,
	redOnBaseLineOf,
	statusLineOf,
	testCodeChangedLineOf,
} from '../../test/red-b-lot-lines.ts'
import {
	HELPER_FILE,
	HELPER_REVISION_REASON,
	HELPER_TOTAL_THREE,
	SUM_CASE_ID,
	SUM_CASE_TITLE,
	SUM_FILE,
	SUM_RIGHT,
	SUM_TEST_FILE,
} from '../../test/red-b-lot.constants.ts'
import { redBGreen, redBLotAt, redBRed, redBTestTextOf } from '../../test/red-b-lot.ts'
import { GREEN_HELPER_POINTER, GREEN_HELPER_REFUSAL } from '../../test/red-b-outdated.constants.ts'
import {
	frozenSummaryOf,
	removeRevision,
	summaryLineOf,
	unusedRevisedLinesOf,
} from '../../test/red-b-outdated.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { reviseEntries, reviseInStation } from '../../test/tdd-store-lot-package.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const FROZEN_FILES = [SUM_TEST_FILE, HELPER_FILE]

/** The text of the cycle's test file with its case's call rewritten (the case hash changes, the case still passes at head). */
const EDITED_TEST_TEXT = redBTestTextOf({
	file: SUM_TEST_FILE,
	cases: [{ title: SUM_CASE_TITLE, expectation: EDITED_EXPECTATION }],
})

/** The lines of a green output that carry the helper refusal and its pointer. */
function helperRefusalLinesOf(output: string): string[] {
	return output
		.split('\n')
		.filter((line) => line.startsWith('tdd green:') || line.startsWith('if only'))
}

describe('the RED-B cycle on one lot', () => {
	it(
		'C1-C9 the test-writer’s red, the refused greens, the revision, the red on the base, the green, the gate and the refusals that remain',
		{ timeout: CYCLE_TIMEOUT },
		async () => {
			// C1: the test-writer's red freezes the test file and the helper
			const lot = await redBLotAt({ phase: 1 })
			expect({
				line: caseLineOf({ output: lot.phase1Output, id: SUM_CASE_ID }),
				summary: summaryLineOf(lot.phase1Output),
			}).toEqual({
				line: statusLineOf({ label: 'red', id: SUM_CASE_ID, detail: FIRST_RED_DETAIL }),
				summary: frozenSummaryOf({ red: 1, refused: 0, files: FROZEN_FILES }),
			})

			// C2: the implementer's production, the helper still wrong
			writeFiles({ root: lot.root, files: { [SUM_FILE]: SUM_RIGHT } })
			const stillFailing = await redBGreen(lot.root)
			expect({
				exitCode: stillFailing.exitCode,
				line: caseLineOf({ output: stillFailing.output, id: SUM_CASE_ID }),
			}).toEqual({
				exitCode: 1,
				line: statusLineOf({ label: 'refused', id: SUM_CASE_ID, detail: STILL_FAILS_DETAIL }),
			})

			// C3: the helper corrected and unfrozen: green refused whole, naming it
			writeFiles({ root: lot.root, files: { [HELPER_FILE]: HELPER_TOTAL_THREE } })
			const refusedWhole = await redBGreen(lot.root)
			expect({
				exitCode: refusedWhole.exitCode,
				lines: helperRefusalLinesOf(refusedWhole.output),
			}).toEqual({
				exitCode: 1,
				lines: [filled(GREEN_HELPER_REFUSAL, { helper: HELPER_FILE }), GREEN_HELPER_POINTER],
			})

			// C4: no entry covers the helper: red names it and the route, nothing frozen
			const refusedRed = await redBRed({ root: lot.root })
			expect({
				exitCode: refusedRed.exitCode,
				line: caseLineOf({ output: refusedRed.output, id: SUM_CASE_ID }),
				summary: summaryLineOf(refusedRed.output),
			}).toEqual({
				exitCode: 1,
				line: testCodeChangedLineOf({ id: SUM_CASE_ID, files: [HELPER_FILE], lot: lot.lot.name }),
				summary: nothingFrozenSummaryOf(1),
			})

			// C5: the revision, written in a test-writer station (the setup fails on any exit but 0)
			await reviseInStation({
				root: lot.root,
				lot: lot.lot,
				entries: [{ case: HELPER_FILE, reason: HELPER_REVISION_REASON }],
			})

			// C6: the case runs once on the lot base: red there, the helper frozen
			const onBase = await redBRed({ root: lot.root })
			expect({
				exitCode: onBase.exitCode,
				line: caseLineOf({ output: onBase.output, id: SUM_CASE_ID }),
				summary: summaryLineOf(onBase.output),
			}).toEqual({
				exitCode: 0,
				line: redOnBaseLineOf({ id: SUM_CASE_ID, detail: RED_ON_BASE_ASSERTION }),
				summary: frozenSummaryOf({ red: 1, refused: 0, files: FROZEN_FILES }),
			})

			// C7: green, and its receipt carries no rollback flag
			const green = await redBGreen(lot.root)
			expect({
				exitCode: green.exitCode,
				line: caseLineOf({ output: green.output, id: SUM_CASE_ID }),
				summary: greenSummaryLineOf(green.output),
				flags: receiptsOfCase({ root: lot.root, id: SUM_CASE_ID }).at(-1)?.flags ?? [],
			}).toEqual({
				exitCode: 0,
				line: greenLineOf(SUM_CASE_ID),
				summary: greenSummaryOf({ green: 1, refused: 0 }),
				flags: [],
			})

			// C8: status says green flagged red on base; the gate's tdd step passes and uses the entry
			const status = await statusOf(lot.root)
			const gatePasses = await gateTddStepPassesIn(lot.root)
			const unusedEntries = await unusedRevisedLinesOf(lot.root)
			expect({
				statusLine: status.output.split('\n').find((line) => line.includes(SUM_CASE_ID)),
				gatePasses,
				unusedEntries,
			}).toEqual({
				statusLine: expect.stringMatching(
					new RegExp(`^green {2}${SUM_CASE_ID}.*${RED_ON_BASE_STATUS_FLAGS}`),
				),
				gatePasses: true,
				unusedEntries: [],
			})

			// C9a: the case body edited after the green, no entry names the case
			const originalTestText = readFileSync(join(lot.root, SUM_TEST_FILE), 'utf8')
			writeFiles({ root: lot.root, files: { [SUM_TEST_FILE]: EDITED_TEST_TEXT } })
			const editedBody = await redBRed({ root: lot.root })
			writeFiles({ root: lot.root, files: { [SUM_TEST_FILE]: originalTestText } })
			expect({
				exitCode: editedBody.exitCode,
				line: caseLineOf({ output: editedBody.output, id: SUM_CASE_ID }),
			}).toEqual({
				exitCode: 1,
				line: statusLineOf({
					label: 'refused',
					id: SUM_CASE_ID,
					detail: CHANGED_AND_PASSES_DETAIL,
				}),
			})

			// C9b: the helper changed again with an entry on the test file (the station still runs): revised with the entry's reason
			await reviseEntries({
				root: lot.root,
				entries: [{ case: SUM_TEST_FILE, reason: TEST_FILE_REVISION_REASON }],
			})
			writeFiles({ root: lot.root, files: { [HELPER_FILE]: HELPER_TOTAL_ONE_PLUS_TWO } })
			const revised = await redBRed({ root: lot.root })
			expect({
				exitCode: revised.exitCode,
				line: caseLineOf({ output: revised.output, id: SUM_CASE_ID }),
			}).toEqual({
				exitCode: 0,
				line: statusLineOf({
					label: 'revised',
					id: SUM_CASE_ID,
					detail: `${TEST_FILE_REVISION_REASON}  fails on the base`,
				}),
			})

			// C9c: the helper changed once more, the entry removed: kept, flagged
			await removeRevision({ root: lot.root, entry: SUM_TEST_FILE })
			await removeRevision({ root: lot.root, entry: HELPER_FILE })
			writeFiles({ root: lot.root, files: { [HELPER_FILE]: HELPER_TOTAL_TWO_PLUS_ONE } })
			const kept = await redBRed({ root: lot.root })
			expect({
				exitCode: kept.exitCode,
				line: caseLineOf({ output: kept.output, id: SUM_CASE_ID }),
			}).toEqual({
				exitCode: 0,
				line: statusLineOf({ label: 'kept', id: SUM_CASE_ID, detail: KEPT_AROUND_FLAG }),
			})
		},
	)
})
