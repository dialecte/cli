/**
 * `tdd red`'s guard run refuses a green case whose test file the guard run cannot list (a production edit broke its
 * import), and nothing else: a guard edited at another hash, or one whose project the run no longer selects, is no
 * refusal (BRK-1, rows L-12..L-14). Each row is a whole scratch package whose cases ran real vitest.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { tddIn as tdd } from '../../test/carry-tdd-workspace.ts'
import { TWO_PROJECTS_CONFIG } from '../../test/case-listing-failure.constants.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	DEP_BROKEN,
	DEP_COMMENTED,
	DEP_FILE,
	G_EDITED_CALL,
	G_LABEL,
	G_P2_LABEL,
	GUARD_PACKAGE_JSON,
	GUARD_WORKFLOW_FILE,
	GUARD_WORKFLOW_TEXT,
	H_FILE,
	OTHER_FILE,
	P2_BROKEN_DEP_CONFIG,
	S_CALL,
	S_LABEL,
	VITEST_CONFIG_NAME,
} from '../../test/tdd-guard-unlisted.constants.ts'
import {
	guardRefusalOf,
	hTextOf,
	provenGuardPackage,
	rollbackLinesOf,
	writeOtherRed,
} from '../../test/tdd-guard-unlisted.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

describe(
	'tdd red: the guard run over a file it cannot list',
	{ timeout: 2 * HELPER_SCENARIO_TIMEOUT },
	() => {
		it('L-12: G green in H, a production edit breaks the import of H, tdd red of another file → refused for G (rollback guard), exit 1', async () => {
			const root = await provenGuardPackage({})
			writeFileSync(join(root, DEP_FILE), DEP_BROKEN)
			writeOtherRed(root)

			const red = await tdd({ cwd: root, argv: ['red', OTHER_FILE] })

			expect({ exitCode: red.exitCode, refusals: rollbackLinesOf(red.output) }).toEqual({
				exitCode: 1,
				refusals: [guardRefusalOf(G_LABEL)],
			})
		})

		it('L-13: G edited in a red run that froze H for a sibling red S (refused as changed and passing), a production edit G still passes, tdd red of another file → no rollback refusal', async () => {
			const root = await provenGuardPackage({})
			writeFiles({ root, files: { [H_FILE]: hTextOf([G_EDITED_CALL, S_CALL]) } })
			const setup = await tdd({ cwd: root, argv: ['red', H_FILE] })
			writeFileSync(join(root, DEP_FILE), DEP_COMMENTED)
			writeOtherRed(root)

			const red = await tdd({ cwd: root, argv: ['red', OTHER_FILE] })

			expect({
				setup: {
					gRefused: setup.output
						.split('\n')
						.some((line) => line.startsWith('refused') && line.includes(G_LABEL)),
					sRed: setup.output
						.split('\n')
						.some((line) => line.startsWith('red') && line.includes(S_LABEL)),
				},
				exitCode: red.exitCode,
				refusals: rollbackLinesOf(red.output),
			}).toEqual({ setup: { gRefused: true, sRed: true }, exitCode: 0, refusals: [] })
		})

		it('L-14: G green in both projects, then H failing in p2 only (a p2 alias of ./dep.ts to a missing file) and CI running p1 only, tdd red of another file → H is no unlisted file of the run: no rollback refusal for G, p2 being outside the selection', async () => {
			const root = await provenGuardPackage({
				files: { 'package.json': GUARD_PACKAGE_JSON, [VITEST_CONFIG_NAME]: TWO_PROJECTS_CONFIG },
			})
			writeFiles({
				root,
				files: {
					[GUARD_WORKFLOW_FILE]: GUARD_WORKFLOW_TEXT,
					[VITEST_CONFIG_NAME]: P2_BROKEN_DEP_CONFIG,
				},
			})
			writeOtherRed(root)

			const red = await tdd({ cwd: root, argv: ['red', OTHER_FILE] })

			expect({
				exitCode: red.exitCode,
				refusals: rollbackLinesOf(red.output).filter((line) => line.includes(G_P2_LABEL)),
			}).toEqual({ exitCode: 0, refusals: [] })
		})
	},
)
