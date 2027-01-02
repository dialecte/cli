/**
 * The refusal of a revised case that passes on the base too and holds a red: its text names the test and a person's
 * `lot voided`, never production; a ledger that stored the prior text reads the same route at `lot accept --by`.
 */
import { lotCommand } from '../../../test/lot-command.ts'
import {
	A4_LABEL,
	A4_RED_AT,
	RETIRE_FILE,
	RETIRE_PERSON,
} from '../../../test/retire-lot.constants.ts'
import { retireWordsOf } from '../../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { VOIDED_ACCEPT_AT, VOIDED_ACCEPT_REASON } from '../../../test/voided-lot.constants.ts'
import { storeRefusalReason, voidedLotOf } from '../../../test/voided-lot.ts'
import { shellWord } from '../shell-quote.ts'
import { PASSES_ON_BASE_TOO_AFTER_RED } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

const ROUTE_TEXT =
	'passes on the base too: the revision proves nothing, and its red receipt rules out an accept; prove it red: in a test-writer station edit the test so it fails on the unchanged production (lot revised), then tdd red; when the case is a guard by nature, a person voids its red: lot voided <case> <reason>'

/** The text ledgers of lots started before the change hold. */
const PRIOR_TEXT =
	'passes on the base too: the revision proves nothing, and its red receipt rules out an accept; prove it red: an edit that makes the case fail, then tdd red'

describe('PASSES_ON_BASE_TOO_AFTER_RED', () => {
	it('names the test-writer station, lot revised and lot voided, never an edit of production', () => {
		expect(PASSES_ON_BASE_TOO_AFTER_RED).toBe(ROUTE_TEXT)
	})
})

describe(
	'lot accept --by over a stored refusal of a revised case passing on the base too',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{ row: 'stored with the prior text', reason: PRIOR_TEXT },
			{ row: 'stored with the present text', reason: ROUTE_TEXT },
		])(
			'$row → exit 2, the route names the test file put back, the test station and lot voided',
			async ({ reason }) => {
				const stranded = await voidedLotOf({ revised: true })
				storeRefusalReason({ stranded, reason })
				const root = shellWord(stranded.lot.worktree)
				const file = shellWord(RETIRE_FILE)
				const testCase = shellWord(A4_LABEL)
				const name = shellWord(stranded.name)

				const result = await lotCommand({
					cwd: stranded.lot.start.repository,
					argv: ['accept', ...retireWordsOf({ stranded, reason: VOIDED_ACCEPT_REASON })],
					now: VOIDED_ACCEPT_AT,
				})

				expect({ exitCode: result.exitCode, output: result.output }).toEqual({
					exitCode: 2,
					output: expect.stringContaining(
						`lot accept --by ${RETIRE_PERSON}: ${testCase} has a red receipt of ${A4_RED_AT.toISOString()} at another version and passes on the lot base as it is now, and a person accept never counts for a case with a red receipt: in the lot's worktree, put the test file back as its red froze it, then after the production change cd ${root} && npx --no-install dialecte tdd green ${file}; or, in a test-writer station, edit the test so it fails on the unchanged production (lot revised), then cd ${root} && npx --no-install dialecte tdd red ${file}; or, when the case is a guard by nature, a person voids its red from the main checkout: lot voided ${testCase} <reason> --by <person> --lot ${name}`,
					),
				})
			},
		)
	},
)
