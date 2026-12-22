/**
 * `lot accept`, `lot accept --by` and `lot gone <case> --by` over a change holding a test file whose cases are not
 * listed (a file that does not parse, or that fails to load in one project): exit 1 with the listing failure, nothing
 * written (BRK-1, rows L-2, L-3, L-4, L-7).
 */
import { basename } from 'node:path'

import {
	LOT_ACCEPT_PERSON,
	LOT_ACCEPT_REASON,
	LOT_B_LABEL,
	LOT_B_FILE,
	P2_BROKEN_CONFIG,
	VITEST_CONFIG_FILE,
} from '../../test/case-listing-failure.constants.ts'
import {
	acceptStateOf,
	breakRedFile,
	brokenSecondFileLotOf,
	redInBrokenFileLotOf,
} from '../../test/case-listing-lot.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { A4_LABEL, RETIRE_FILE } from '../../test/retire-lot.constants.ts'
import { retire, retireWordsOf, stateOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { linesOf } from '../lib/print/print.ts'
import { CASES_NOT_LISTED_FAILURE } from '../lib/tdd/case-listing.constants.ts'
import { RETIRE_LINES } from './lot-retire.constants.ts'
import { LOT_ACCEPT_LISTING_FAILURE } from './lot.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The listing failure naming one file: what `readCaseHashes` answers. */
function notListedFailureOf(file: string): string {
	return fillMessage({
		template: CASES_NOT_LISTED_FAILURE,
		values: { count: '1', files: file },
	})
}

describe(
	'lot accept over a change holding a test file whose cases are not listed',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('L-2: the lane accepts a case of B, B not parsing → exit 1, lot accept: the listing failure, nothing written', async () => {
			const lot = await brokenSecondFileLotOf()
			const before = acceptStateOf({ lot })

			const result = await lotCommand({
				cwd: lot.worktree,
				argv: ['accept', LOT_B_LABEL, LOT_ACCEPT_REASON],
			})

			expect({
				exitCode: result.exitCode,
				printed: linesOf(result.output),
				state: acceptStateOf({ lot }),
			}).toEqual({
				exitCode: 1,
				printed: [
					fillMessage({
						template: LOT_ACCEPT_LISTING_FAILURE,
						values: { failure: notListedFailureOf(LOT_B_FILE) },
					}),
				],
				state: before,
			})
		})

		it('L-3: a person accepts a case of B from the main checkout, B not parsing → exit 1, the listing failure, nothing written', async () => {
			const lot = await brokenSecondFileLotOf()
			const before = acceptStateOf({ lot })

			const result = await lotCommand({
				cwd: lot.start.repository,
				argv: [
					'accept',
					LOT_B_LABEL,
					LOT_ACCEPT_REASON,
					'--by',
					LOT_ACCEPT_PERSON,
					'--lot',
					basename(lot.lotFolder),
				],
			})

			expect({
				exitCode: result.exitCode,
				printed: linesOf(result.output),
				state: acceptStateOf({ lot }),
			}).toEqual({
				exitCode: 1,
				printed: [
					fillMessage({
						template: LOT_ACCEPT_LISTING_FAILURE,
						values: { failure: notListedFailureOf(LOT_B_FILE) },
					}),
				],
				state: before,
			})
		})
	},
)

describe(
	'lot gone <case> --by over a change whose red case sits in a file that does not load',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('L-4: A4 red in F, F no longer parsing, A4 kept in it → exit 1, lot gone: the listing failure, no retirement', async () => {
			const stranded = await redInBrokenFileLotOf({ twoProjects: false })
			breakRedFile({ stranded })
			const before = stateOf({ stranded })

			const result = await retire({
				cwd: stranded.lot.start.repository,
				words: retireWordsOf({ stranded }),
			})

			expect({
				exitCode: result.exitCode,
				printed: linesOf(result.output),
				state: stateOf({ stranded }),
			}).toEqual({
				exitCode: 1,
				printed: [
					fillMessage({
						template: RETIRE_LINES.listingFailure,
						values: { failure: notListedFailureOf(RETIRE_FILE) },
					}),
				],
				state: before,
			})
		})

		it('L-7: A4 red in both projects, F then failing to load in p2 only → exit 1, lot gone: the listing failure, no retirement', async () => {
			const stranded = await redInBrokenFileLotOf({ twoProjects: true })
			writeFiles({
				root: stranded.lot.worktree,
				files: { [VITEST_CONFIG_FILE]: P2_BROKEN_CONFIG },
			})
			const before = stateOf({ stranded })

			const result = await retire({
				cwd: stranded.lot.start.repository,
				words: retireWordsOf({ stranded, testCase: `${A4_LABEL} [p2]` }),
			})

			expect({
				exitCode: result.exitCode,
				printed: linesOf(result.output),
				state: stateOf({ stranded }),
			}).toEqual({
				exitCode: 1,
				printed: [
					fillMessage({
						template: RETIRE_LINES.listingFailure,
						values: { failure: notListedFailureOf(RETIRE_FILE) },
					}),
				],
				state: before,
			})
		})
	},
)
