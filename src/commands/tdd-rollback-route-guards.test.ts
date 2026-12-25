/**
 * The routes the readers refuse stay refused (design TDO-1 step 3): on the guard shape (the TDO case proven, its table
 * grown, an unrelated production file written) a person accept of the named case is refused as proven, a case-form
 * `lot revised` with only the data edited leaves the refusal standing, and an edit of the case's own call under a
 * case-form `lot revised` makes the run recorded. Each case runs real vitest runs on a station lot's worktree.
 */
import { lotCommand } from '../../test/lot-command.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	TDO_ADD_TEST_GROWN,
	TDO_CASE,
	TDO_EXTRA_PRODUCTION,
	TDO_NOW,
} from '../../test/tdo-guard-production.constants.ts'
import {
	declareTdoRevised,
	readLedger,
	receiptsAfter,
	recordedSince,
	tdd,
} from '../../test/tdo-guard-production.ts'
import {
	TDO_ADD_TEST_CALL_EDITED,
	TDO_GUARD_ACCEPT_REASON,
	TDO_GUARD_PERSON,
	TDO_GUARDS_LOT_TIMEOUT,
} from '../../test/tdo-route-guards.constants.ts'
import { provenTdoLot } from '../../test/tdo-route-guards.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { ROLLBACK_REFUSAL_PREFIX, ROLLBACK_REFUSALS } from '../lib/tdd/tdd.constants.ts'
import { PERSON_ACCEPT_RED_REFUSALS } from './lot.constants.ts'

import { describe, expect, it } from 'vitest'

const CASE_LABEL = `${TDO_CASE.file}::${TDO_CASE.name}`

/** The guard refusal line naming the TDO case, its green dated as the receipts of these rows are. */
const GUARD_LINE = fillMessage({
	template: ROLLBACK_REFUSALS.guard,
	values: { case: CASE_LABEL, at: TDO_NOW.toISOString() },
})

function linesOf(output: string): string[] {
	return output.split('\n')
}

function hasRefusalLine(output: string): boolean {
	return linesOf(output).some((line) => line.startsWith(ROLLBACK_REFUSAL_PREFIX))
}

/** The grown table and an unrelated production file: production moved, the TDO case's data outside its call changed. */
function writeGuardShape(params: { root: string; testText: string }): void {
	writeFiles({
		root: params.root,
		files: { [TDO_CASE.file]: params.testText, 'src/extra.ts': TDO_EXTRA_PRODUCTION },
	})
}

describe(
	'tdd red: the routes the readers refuse stay refused',
	{ timeout: TDO_GUARDS_LOT_TIMEOUT },
	() => {
		it('a person accept of the case the guard refusal names -> refused as proven at this version, exit 2', async () => {
			const { root, lot } = await provenTdoLot()
			writeGuardShape({ root, testText: TDO_ADD_TEST_GROWN })
			const refused = await tdd({ cwd: root, argv: ['red'] })
			const receipts = receiptsAfter({ root, before: 0 })
			const red = receipts.find((receipt) => receipt.kind === 'red')
			const green = receipts.find((receipt) => receipt.kind === 'green')

			const accept = await lotCommand({
				cwd: root,
				argv: [
					'accept',
					CASE_LABEL,
					TDO_GUARD_ACCEPT_REASON,
					'--by',
					TDO_GUARD_PERSON,
					'--lot',
					lot.name,
				],
				now: TDO_NOW,
			})

			expect({
				refused: linesOf(refused.output).includes(GUARD_LINE),
				exitCode: accept.exitCode,
				line: accept.output.includes(
					fillMessage({
						template: PERSON_ACCEPT_RED_REFUSALS.proven,
						values: {
							who: TDO_GUARD_PERSON,
							case: shellWord(CASE_LABEL),
							at: red?.at ?? 'no red',
							provenAt: green?.at ?? 'no green',
						},
					}),
				),
			}).toEqual({ refused: true, exitCode: 2, line: true })
		})

		it('the guard shape with a case-form lot revised of the case and only the table edited -> still refused naming the case', async () => {
			const { root, lot } = await provenTdoLot()
			declareTdoRevised({ root, lot })
			writeGuardShape({ root, testText: TDO_ADD_TEST_GROWN })
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				refusalLine: linesOf(red.output).includes(GUARD_LINE),
				recorded: recordedSince({ root, before }),
			}).toEqual({ exitCode: 1, refusalLine: true, recorded: ['refused'] })
		})

		it("the guard shape with the case's own call edited under a case-form lot revised -> the run recorded, exit 0", async () => {
			const { root, lot } = await provenTdoLot()
			declareTdoRevised({ root, lot })
			writeGuardShape({ root, testText: TDO_ADD_TEST_CALL_EDITED })
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				refusalLine: hasRefusalLine(red.output),
				receipts: receiptsAfter({ root, before }).map((receipt) => receipt.kind),
			}).toEqual({ exitCode: 0, refusalLine: false, receipts: ['red'] })
		})
	},
)
