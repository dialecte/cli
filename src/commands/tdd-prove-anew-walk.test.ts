/** Each printed route that answers a receipt is walked as printed, production left as it is. */
import { unlinkSync } from 'node:fs'
import { join } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import {
	NO_GREEN_ADD_LABEL,
	NO_GREEN_ADD_STUB,
	NO_GREEN_ADD_TEST,
	NO_GREEN_EXTRA,
	NO_GREEN_SUB_LABEL,
	NO_GREEN_SUB_STUB,
	NO_GREEN_SUB_TEST,
	PACKAGE_A,
	PACKAGE_B,
	SETUP_RED_AT,
	WALK_RED_AT,
	WALK_RUNNERS,
} from '../../test/prove-anew-lot.constants.ts'
import {
	caseLinesOf,
	printedVerbsOf,
	productionOf,
	receiptsElsewhereLot,
	runPrinted,
	unnamedLot,
	walkRoute,
} from '../../test/prove-anew-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { elsewhereLine, stepOf } from '../../test/tdd-ledger-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const TDD_LINES = /rollback|not counted|went back/

describe(
	'the printed steps, production left as it is',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{ id: 'vitest, code right on the base', runner: 'vitest', code: 'rightOnBase' },
			{ id: 'vitest, code new in the lot', runner: 'vitest', code: 'newInLot' },
			{ id: 'vitest, code in another package', runner: 'vitest', code: 'elsewhere' },
			{ id: 'pytest, code right on the base', runner: 'pytest', code: 'rightOnBase' },
			{ id: 'pytest, code new in the lot', runner: 'pytest', code: 'newInLot' },
			{ id: 'pytest, code in another package', runner: 'pytest', code: 'elsewhere' },
		] as const)(
			'receipts of another package, $id -> accepted and the gate passes',
			async ({ runner, code }) => {
				const lot = await receiptsElsewhereLot({ runner, code })
				const { label } = WALK_RUNNERS[runner]
				const before = productionOf({ lot, runner })
				const refused = await tddIn({ cwd: join(lot.worktree, PACKAGE_B), argv: ['red'] })
				const route = refused.output
					.split('\n')
					.filter((line) => line.startsWith('receipts of another package'))

				const walked = await walkRoute({
					lot,
					folder: PACKAGE_B,
					label,
					verbs: printedVerbsOf(route.join('\n')),
				})

				expect({
					route,
					exits: walked.exits,
					red: walked.red,
					gate: walked.gate,
					production: productionOf({ lot, runner }),
				}).toEqual({
					route: [elsewhereLine(label)],
					exits: [['accept', 0]],
					red: [`accepted ${label}`],
					gate: 'passed',
					production: before,
				})
			},
		)

		it.each([
			{ id: 'vitest, holding a red', runner: 'vitest', holds: 'red', verbs: ['voided', 'accept'] },
			{ id: 'pytest, holding a red', runner: 'pytest', holds: 'red', verbs: ['voided', 'accept'] },
			{ id: 'vitest, holding none', runner: 'vitest', holds: 'none', verbs: ['accept'] },
			{ id: 'pytest, holding none', runner: 'pytest', holds: 'none', verbs: ['accept'] },
		] as const)(
			'receipts that name no package, $id -> accepted, the gate passes and the line is gone',
			async ({ runner, holds, verbs }) => {
				const lot = await unnamedLot({ runner, holds })
				const { label } = WALK_RUNNERS[runner]
				const before = productionOf({ lot, runner })
				const line = (await stepOf(join(lot.worktree, PACKAGE_A))).unnamed.join('\n')
				const printed = printedVerbsOf(line)
				// the void is printed for a case holding a red alone
				const followed = printed.filter((verb) => verbs.some((wanted) => wanted === verb))

				const walked = await walkRoute({ lot, folder: PACKAGE_A, label, verbs: followed })

				expect({
					printed,
					exits: walked.exits,
					red: walked.red,
					gate: walked.gate,
					unnamed: walked.unnamed,
					production: productionOf({ lot, runner }),
				}).toEqual({
					printed: ['voided', 'accept'],
					exits: verbs.map((verb) => [verb, 0]),
					red: [`accepted ${label}`],
					gate: 'passed',
					unnamed: [],
					production: before,
				})
			},
		)

		it('the no-green clause followed: a void, then tdd red -> the red recorded and counted', async () => {
			const lot = await rebuiltLot({
				committed: { 'src/add.ts': NO_GREEN_ADD_STUB, 'src/sub.ts': NO_GREEN_SUB_STUB },
				source: { canned: true },
				rebuilt: { 'src/extra.ts': NO_GREEN_EXTRA, 'src/add.test.ts': NO_GREEN_ADD_TEST },
				from: false,
			})
			const cwd = lot.worktree
			await tddIn({ cwd, argv: ['red'], now: SETUP_RED_AT })
			unlinkSync(join(cwd, 'src/extra.ts'))
			writeFiles({ root: cwd, files: { 'src/sub.test.ts': NO_GREEN_SUB_TEST } })
			const flagged = await tddIn({ cwd, argv: ['red', 'src/sub.test.ts'], now: SETUP_RED_AT })

			const verbs = printedVerbsOf(flagged.output)
			const exits: number[] = []
			for (const verb of verbs) {
				const exit = await runPrinted({ lot, folder: '.', verb, label: NO_GREEN_ADD_LABEL })
				exits.push(exit)
			}
			const again = await tddIn({ cwd, argv: ['red'], now: WALK_RED_AT })

			expect({
				verbs,
				exits,
				exitCode: again.exitCode,
				red: caseLinesOf(again.output).sort(),
				uncounted: again.output.split('\n').filter((line) => TDD_LINES.test(line)),
			}).toEqual({
				verbs: ['voided'],
				exits: [0],
				exitCode: 0,
				red: [`red ${NO_GREEN_ADD_LABEL}`, `red ${NO_GREEN_SUB_LABEL}`],
				uncounted: [],
			})
		})
	},
)
