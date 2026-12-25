/**
 * `lot gone <case> <reason> --by <who> --lot <lot>` refuses, exit 2 (exit 1 when a file will not read), and writes
 * nothing: the case still in its file, no signature, a signer that is no person, the wrong place, no red receipt (with
 * the projects as a hint), a red already retired, cases of the change that cannot be listed (a lot file that does not
 * read, a test file that does not load), a ledger that does not read, words that are not the form.
 */
import { realpathSync, writeFileSync } from 'node:fs'

import { UNREADABLE_DECLARATION_TEXT } from '../../test/carry-workspace.constants.ts'
import { UNCLOSED_CALL_TAIL } from '../../test/case-listing-failure.constants.ts'
import {
	A4B_LABEL,
	A4B_CALL,
	A4_CALL,
	A4_LABEL,
	A4_RED_AT,
	BROKEN_LEDGER_TEXT,
	FIRST_PROJECT,
	MISTYPED_LABEL,
	RETIRE_FILE,
	RETIRE_REASON,
	RETIRE_USAGE_FRAGMENT,
	SECOND_PROJECT,
	SUM_LABEL,
	SUM_CALL,
} from '../../test/retire-lot.constants.ts'
import {
	retire,
	retireA4,
	retireWordsOf,
	runByProjects,
	retireTestOf,
	stateOf,
	strandedLotOf,
} from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { linesOf } from '../lib/print/print.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { PERSON_SIGNER_REFUSALS } from '../lib/store/signer-rules.constants.ts'
import { CASES_NOT_LISTED_FAILURE } from '../lib/tdd/case-listing.constants.ts'
import { ledgerPath } from '../lib/tdd/tdd-files.ts'
import { readCaseHashes } from '../lib/tdd/tdd-state.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { RETIRE_LINES } from './lot-retire.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The main checkout as git and the cli print it: canonical (WIN-1). */
function mainOf(stranded: StrandedLot): string {
	return realpathSync.native(stranded.lot.start.repository)
}

/** What a refusal row sees: where the verb ran, its words, and the line it must print. */
type Refusal = {
	row: string
	/** The lot has run A4b's refusal, accept and acceptance (a row that names A4b needs them). */
	accepted?: true
	/** What the row does to the lot before the verb runs. */
	given?: (stranded: StrandedLot) => void | Promise<void>
	cwd: (stranded: StrandedLot) => string
	words: (stranded: StrandedLot) => string[]
	exitCode: number
	/** The one printed line the row expects; none for a row that pins only the exit code. */
	line?: (stranded: StrandedLot) => string | Promise<string>
}

const ROWS: Refusal[] = [
	{
		row: 'X1: the case is still in its file → exit 2, stillListed, nothing written',
		given: (stranded) =>
			writeFiles({
				root: stranded.lot.worktree,
				files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL, A4B_CALL]) },
			}),
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded }),
		exitCode: 2,
		line: () => fillMessage({ template: RETIRE_LINES.stillListed, values: { case: A4_LABEL } }),
	},
	{
		row: 'X2: no --by, run from the lot worktree → exit 2, noSignature naming the full form with the lot, nothing written',
		cwd: (stranded) => stranded.lot.worktree,
		words: (stranded) => retireWordsOf({ stranded, by: false, lot: false }),
		exitCode: 2,
		line: (stranded) =>
			fillMessage({
				template: RETIRE_LINES.noSignature,
				values: {
					case: shellWord(A4_LABEL),
					reason: shellWord(RETIRE_REASON),
					main: shellWord(mainOf(stranded)),
					lot: shellWord(stranded.name),
				},
			}),
	},
	{
		row: 'X2: no --by, no lot at the cwd (the main checkout) → exit 2, noSignature holding <lot>, nothing written',
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded, by: false, lot: false }),
		exitCode: 2,
		line: (stranded) =>
			fillMessage({
				template: RETIRE_LINES.noSignature,
				values: {
					case: shellWord(A4_LABEL),
					reason: shellWord(RETIRE_REASON),
					main: shellWord(mainOf(stranded)),
					lot: '<lot>',
				},
			}),
	},
	// a station name signs as a session: refused like the lot-session (STP-1 R-4)
	...['orchestrator', 'lot-session', 'implementer', 'test-reviewer'].map((by): Refusal => ({
		row: `X3: --by ${by} from the main checkout → exit 2, the signer refusal of verb gone, nothing written`,
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded, by }),
		exitCode: 2,
		line: (stranded) =>
			fillMessage({
				template: PERSON_SIGNER_REFUSALS.signer,
				values: { verb: 'gone', who: by, main: mainOf(stranded) },
			}),
	})),
	{
		row: "X4: a person line run from the lot's linked worktree → exit 2, the place refusal of verb gone (canonical path), nothing written",
		cwd: (stranded) => stranded.lot.worktree,
		words: (stranded) => retireWordsOf({ stranded }),
		exitCode: 2,
		line: (stranded) =>
			fillMessage({
				template: PERSON_SIGNER_REFUSALS.place,
				values: { verb: 'gone', path: mainOf(stranded) },
			}),
	},
	{
		row: 'X5: a mistyped case id (no receipt) → exit 2, noRed naming no project, nothing written',
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded, testCase: MISTYPED_LABEL }),
		exitCode: 2,
		line: (stranded) =>
			fillMessage({
				template: RETIRE_LINES.noRed,
				values: { case: MISTYPED_LABEL, lot: stranded.name },
			}),
	},
	{
		row: 'X14: the label held by projects p1 and p2, given without a suffix → exit 2, noRed listing p1 and p2, nothing written',
		given: (stranded) => runByProjects({ stranded, projects: [FIRST_PROJECT, SECOND_PROJECT] }),
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded }),
		exitCode: 2,
		line: (stranded) =>
			fillMessage({
				template: RETIRE_LINES.noRedProjects,
				values: {
					case: A4_LABEL,
					lot: stranded.name,
					projects: `${FIRST_PROJECT}, ${SECOND_PROJECT}`,
				},
			}),
	},
	{
		row: 'X6: a case holding only an accepted receipt (A4b) → exit 2, noRed, nothing written',
		accepted: true,
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded, testCase: A4B_LABEL }),
		exitCode: 2,
		line: (stranded) =>
			fillMessage({
				template: RETIRE_LINES.noRed,
				values: { case: A4B_LABEL, lot: stranded.name },
			}),
	},
	{
		row: 'X6: a case still in its file holding only an unchanged receipt (the sum case of the base) → exit 2, noRed, nothing written',
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded, testCase: SUM_LABEL }),
		exitCode: 2,
		line: (stranded) =>
			fillMessage({
				template: RETIRE_LINES.noRed,
				values: { case: SUM_LABEL, lot: stranded.name },
			}),
	},
	{
		row: 'X7: the same retirement run twice → the second exit 2, already, one line in the store',
		given: async (stranded) => {
			await retireA4({ stranded })
		},
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded }),
		exitCode: 2,
		line: () =>
			fillMessage({
				template: RETIRE_LINES.already,
				values: { case: A4_LABEL, redAt: A4_RED_AT.toISOString() },
			}),
	},
	{
		row: 'X8: the cases of the change cannot be listed (the lot file does not read) → exit 1, listingFailure, nothing written',
		given: (stranded) =>
			writeFiles({
				root: stranded.lot.worktree,
				files: { [LOT_FILE]: UNREADABLE_DECLARATION_TEXT },
			}),
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded }),
		exitCode: 1,
		line: async (stranded) => {
			const listed = await readCaseHashes({ root: stranded.lot.worktree })
			return fillMessage({
				template: RETIRE_LINES.listingFailure,
				values: { failure: 'failure' in listed ? listed.failure : 'the listing did not fail' },
			})
		},
	},
	{
		row: 'X8: a test file does not parse (the cases of the change cannot be listed) → exit 1, listingFailure, nothing written',
		given: (stranded) =>
			writeFiles({
				root: stranded.lot.worktree,
				files: {
					[RETIRE_FILE]: `${retireTestOf([SUM_CALL, A4B_CALL])}${UNCLOSED_CALL_TAIL}`,
				},
			}),
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded }),
		exitCode: 1,
		line: () =>
			fillMessage({
				template: RETIRE_LINES.listingFailure,
				values: {
					failure: fillMessage({
						template: CASES_NOT_LISTED_FAILURE,
						values: { count: '1', files: RETIRE_FILE },
					}),
				},
			}),
	},
	{
		row: 'X15: the ledger does not read at retire time → exit 1, nothing written',
		given: (stranded) => writeFileSync(ledgerPath(stranded.lot.worktree), BROKEN_LEDGER_TEXT),
		cwd: (stranded) => stranded.lot.start.repository,
		words: (stranded) => retireWordsOf({ stranded }),
		exitCode: 1,
	},
]

describe(
	'lot gone <case> <reason> --by <who> --lot <lot> refuses and writes nothing',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(ROWS)('$row', async (row) => {
			const stranded = await strandedLotOf({ accepted: row.accepted === true })
			await row.given?.(stranded)
			const before = stateOf({ stranded })
			const line = await row.line?.(stranded)

			const result = await retire({ cwd: row.cwd(stranded), words: row.words(stranded) })

			expect({
				exitCode: result.exitCode,
				printed: line === undefined ? [] : linesOf(result.output).filter((shown) => shown === line),
				state: stateOf({ stranded }),
			}).toEqual({
				exitCode: row.exitCode,
				printed: line === undefined ? [] : [line],
				state: before,
			})
		})
	},
)

/** Words that are not the form: the usage line answers, whatever the lot holds. */
const USAGE_ROWS: Array<{ row: string; words: (stranded: StrandedLot) => string[] }> = [
	{
		row: 'X9: --by without --lot',
		words: (stranded: StrandedLot) => retireWordsOf({ stranded, lot: false }),
	},
	{
		row: 'X9: --lot without --by',
		words: (stranded: StrandedLot) => retireWordsOf({ stranded, by: false }),
	},
	{
		row: 'X9: an empty reason',
		words: (stranded: StrandedLot) => retireWordsOf({ stranded, reason: '' }),
	},
	{
		row: 'X9: an empty case',
		words: (stranded: StrandedLot) => retireWordsOf({ stranded, testCase: '' }),
	},
	{
		row: 'X9: a file with --by',
		words: (stranded: StrandedLot) => retireWordsOf({ stranded, testCase: RETIRE_FILE }),
	},
]

describe(
	'lot gone with words that are not the form: usage',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(USAGE_ROWS)(
			'$row → exit 2, the usage line holding the new form, nothing written',
			async (row) => {
				const stranded = await strandedLotOf({ accepted: false })
				const before = stateOf({ stranded })

				const result = await retire({
					cwd: stranded.lot.start.repository,
					words: row.words(stranded),
				})

				expect({
					exitCode: result.exitCode,
					usageShown: result.output === renderLotUsage(),
					usageHoldsForm: renderLotUsage().includes(RETIRE_USAGE_FRAGMENT),
					state: stateOf({ stranded }),
				}).toEqual({ exitCode: 2, usageShown: true, usageHoldsForm: true, state: before })
			},
		)
	},
)
