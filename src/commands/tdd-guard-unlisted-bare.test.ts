/**
 * A bare `tdd red` (no file named) where a production edit breaks the import of a frozen file holding greens: the
 * guard run lists the file `unlisted` and refuses its guard before red's own per-file `cannot list` refusals, so the
 * whole red is refused as a rollback, fail closed (BRK-1, row L-12b).
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { tddIn as tdd } from '../../test/carry-tdd-workspace.ts'
import { DEP_BROKEN, DEP_FILE, G_LABEL } from '../../test/tdd-guard-unlisted.constants.ts'
import {
	guardRefusalOf,
	provenGuardPackage,
	rollbackLinesOf,
} from '../../test/tdd-guard-unlisted.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

describe(
	'a bare tdd red over a frozen file a production edit stopped loading',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		it('L-12b: G green in H, a production edit breaks the import of H, tdd red → refused for G (rollback guard), exit 1', async () => {
			const root = await provenGuardPackage({})
			writeFileSync(join(root, DEP_FILE), DEP_BROKEN)

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({ exitCode: red.exitCode, refusals: rollbackLinesOf(red.output) }).toEqual({
				exitCode: 1,
				refusals: [guardRefusalOf(G_LABEL)],
			})
		})
	},
)
