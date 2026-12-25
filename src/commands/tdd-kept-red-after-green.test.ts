/**
 * `red after green` reads a kept green too (design TDO-1 D1b): a case kept beside a red sibling (its receipt `kept`
 * flagged `test code changed around it`), then red again with its table grown at the same production, is flagged
 * `red after green`, unless a case-form `lot revised` names it. Each case runs real vitest runs on its own package.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { TDO_CASE, TDO_FLAG_RED_AFTER_GREEN } from '../../test/tdo-guard-production.constants.ts'
import {
	declareTdoRevised,
	lotVitestPackage,
	readLedger,
	receiptsAfter,
	tdd,
} from '../../test/tdo-guard-production.ts'
import {
	TDO_ADD_TEST_WITH_SIBLING_GROWN,
	TDO_KEPT_FLAG,
	TDO_ROUTES_LOT_TIMEOUT,
	TDO_ROUTES_SCENARIO_TIMEOUT,
} from '../../test/tdo-rollback-routes.constants.ts'
import { keptBesideRedSibling } from '../../test/tdo-rollback-routes.ts'

import { describe, expect, it } from 'vitest'

/** The case's receipts since `before` entries, as the kind and the flags. */
function caseReceiptsAfter(params: { root: string; before: number }) {
	return receiptsAfter(params)
		.filter((receipt) => receipt.name === TDO_CASE.name)
		.map((receipt) => ({ kind: receipt.kind, flags: receipt.flags ?? [] }))
}

describe('tdd red: a kept green flags its re-red', { timeout: TDO_ROUTES_SCENARIO_TIMEOUT }, () => {
	it('a case kept beside a red sibling, then its table grown with production untouched -> the case recorded red flagged red after green', async () => {
		const root = createVitestPackage({})
		await keptBesideRedSibling(root)
		const kept = caseReceiptsAfter({ root, before: 0 })
		writeFileSync(join(root, TDO_CASE.file), TDO_ADD_TEST_WITH_SIBLING_GROWN)
		const before = readLedger(root).entries.length

		await tdd({ cwd: root, argv: ['red'] })

		expect({ kept, red: caseReceiptsAfter({ root, before }) }).toEqual({
			kept: [
				{ kind: 'red', flags: [] },
				{ kind: 'green', flags: [] },
				{ kind: 'kept', flags: [TDO_KEPT_FLAG] },
			],
			red: [{ kind: 'red', flags: [TDO_FLAG_RED_AFTER_GREEN] }],
		})
	})
})

describe(
	'tdd red: a kept green under a case-form lot revised',
	{ timeout: TDO_ROUTES_LOT_TIMEOUT },
	() => {
		it('the same kept history (red, green, kept flagged) with a case-form lot revised of the case -> the case recorded red, no flag', async () => {
			const { root, lot } = lotVitestPackage()
			await keptBesideRedSibling(root)
			const kept = caseReceiptsAfter({ root, before: 0 })
			declareTdoRevised({ root, lot })
			writeFileSync(join(root, TDO_CASE.file), TDO_ADD_TEST_WITH_SIBLING_GROWN)
			const before = readLedger(root).entries.length

			await tdd({ cwd: root, argv: ['red'] })

			expect({ kept, red: caseReceiptsAfter({ root, before }) }).toEqual({
				kept: [
					{ kind: 'red', flags: [] },
					{ kind: 'green', flags: [] },
					{ kind: 'kept', flags: [TDO_KEPT_FLAG] },
				],
				red: [{ kind: 'red', flags: [] }],
			})
		})
	},
)
