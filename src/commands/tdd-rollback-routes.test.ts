/**
 * Every route a rollback refusal prints is one the engine takes (design TDO-1 D2): the guard route names the call
 * edit, the put-back then `tdd green` then `tdd red` route and a person's `lot gone`, and no `lot accept`; the
 * whole-state route is the uncounted red route then the no-green clause. The routes are followed end to end. Each case
 * runs real vitest runs on its own scratch package.
 */
import { unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	TDO_ADD_TEST,
	TDO_ADD_TEST_GROWN,
	TDO_CASE,
	TDO_EXTRA_PRODUCTION,
	TDO_FLAG_RED_AFTER_GREEN,
	TDO_MORE_CASE,
	TDO_MORE_TEST,
	TDO_NOW,
} from '../../test/tdo-guard-production.constants.ts'
import { proveTdo, readLedger, receiptsAfter, tdd } from '../../test/tdo-guard-production.ts'
import {
	TDO_ACCEPT_VERB,
	TDO_GUARD_ROUTE,
	TDO_ROUTES_FOLLOWED_TIMEOUT,
	TDO_ROUTES_SCENARIO_TIMEOUT,
	TDO_WHOLE_STATE_ROUTE,
} from '../../test/tdo-rollback-routes.constants.ts'
import {
	guardRefusedPackage,
	routeLineOf,
	wholeStateRefusedPackage,
} from '../../test/tdo-rollback-routes.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { ROLLBACK_REFUSALS } from '../lib/tdd/tdd.constants.ts'

import { describe, expect, it } from 'vitest'

function linesOf(output: string): string[] {
	return output.split('\n')
}

/** The lines of a refusal that are routes (they start with the route's lead), and whether one names a person accept. */
function routeReadOf(output: string): { routes: string[]; namesAccept: boolean } {
	const routes = linesOf(output).filter((line) => line.startsWith('if the revert is honest'))
	return { routes, namesAccept: routes.some((line) => line.includes(TDO_ACCEPT_VERB)) }
}

const WHOLE_STATE_LINE = fillMessage({
	template: ROLLBACK_REFUSALS.wholeState,
	values: { at: TDO_NOW.toISOString(), case: `${TDO_CASE.file}::${TDO_CASE.name}` },
})

describe(
	'tdd red: the route a rollback refusal prints',
	{ timeout: TDO_ROUTES_SCENARIO_TIMEOUT },
	() => {
		it('a guard refusal -> its route names the call edit, the put-back route and lot gone, and no lot accept', async () => {
			const { red } = await guardRefusedPackage()

			expect({ exitCode: red.exitCode, ...routeReadOf(red.output) }).toEqual({
				exitCode: 1,
				routes: [routeLineOf({ template: TDO_GUARD_ROUTE })],
				namesAccept: false,
			})
		})

		it('a whole-state refusal -> its route is the uncounted red route then the no-green clause, and no lot accept', async () => {
			const { red } = await wholeStateRefusedPackage()

			expect({
				exitCode: red.exitCode,
				refusal: linesOf(red.output).includes(WHOLE_STATE_LINE),
				...routeReadOf(red.output),
			}).toEqual({
				exitCode: 1,
				refusal: true,
				routes: [routeLineOf({ template: TDO_WHOLE_STATE_ROUTE })],
				namesAccept: false,
			})
		})
	},
)

describe(
	'tdd red: the routes followed end to end',
	{ timeout: TDO_ROUTES_FOLLOWED_TIMEOUT },
	() => {
		it('a guard refusal, its route followed (the test file put back as frozen, tdd green of it, the table grown again, tdd red) -> the case recorded red flagged red after green, exit 0', async () => {
			const { root, red: refused } = await guardRefusedPackage()
			writeFileSync(join(root, TDO_CASE.file), TDO_ADD_TEST)
			const green = await tdd({ cwd: root, argv: ['green', TDO_CASE.file] })
			writeFileSync(join(root, TDO_CASE.file), TDO_ADD_TEST_GROWN)
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				refusedExit: refused.exitCode,
				greenExit: green.exitCode,
				redExit: red.exitCode,
				receipts: receiptsAfter({ root, before }).map((receipt) => ({
					kind: receipt.kind,
					name: receipt.name,
					flags: receipt.flags ?? [],
				})),
			}).toEqual({
				refusedExit: 1,
				greenExit: 0,
				redExit: 0,
				receipts: [{ kind: 'red', name: TDO_CASE.name, flags: [TDO_FLAG_RED_AFTER_GREEN] }],
			})
		})

		it('a whole-state return breaking no green, its route followed (tdd green of the green case file, then tdd red of the new file) -> the new case recorded red, exit 0, no rollback flag', async () => {
			const root = createVitestPackage({})
			await proveTdo(root)
			writeFiles({ root, files: { 'src/extra.ts': TDO_EXTRA_PRODUCTION } })
			await tdd({ cwd: root, argv: ['green', TDO_CASE.file] })
			unlinkSync(join(root, 'src/extra.ts'))
			writeFiles({ root, files: { [TDO_MORE_CASE.file]: TDO_MORE_TEST } })
			const refused = await tdd({ cwd: root, argv: ['red'] })
			const green = await tdd({ cwd: root, argv: ['green', TDO_CASE.file] })
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red', TDO_MORE_CASE.file] })

			expect({
				refusedExit: refused.exitCode,
				refusal: linesOf(refused.output).includes(WHOLE_STATE_LINE),
				greenExit: green.exitCode,
				redExit: red.exitCode,
				receipts: receiptsAfter({ root, before }).map((receipt) => ({
					kind: receipt.kind,
					name: receipt.name,
					flags: receipt.flags ?? [],
				})),
			}).toEqual({
				refusedExit: 1,
				refusal: true,
				greenExit: 0,
				redExit: 0,
				receipts: [{ kind: 'red', name: TDO_MORE_CASE.name, flags: [] }],
			})
		})
	},
)
