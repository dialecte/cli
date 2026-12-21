/**
 * `tdd green` and a retirement: the red of a case that left its file, retired by a person, is owed no verdict; the
 * same name put back starts fresh (it needs its own red); the refusal of an orphaned red names the retirement route.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { readdedLotOf } from '../../test/retire-lot-readded.ts'
import { A4_LABEL, A4B_LABEL } from '../../test/retire-lot.constants.ts'
import { fixProduction, retireByHand, strandedLotOf } from '../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { linesOf } from '../lib/print/print.ts'
import { GREEN_BALANCE_REASONS } from '../lib/tdd/green-books.constants.ts'
import { NO_RED_RECEIPT } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** What a row saw and what it must have seen. */
type Seen = { observed: unknown; expected: unknown }

/** The words the orphaned-red refusal must name beside `lot moved`: the retirement verb, its two options. */
const ROUTE_WORDS = ['lot gone <case> <reason> --by', '--lot', 'lot moved']

describe(
	'tdd green with the retirements of the lot store',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{
				row: 'G1: the A4/A4b lot after the retirement of A4 → exit 0, no refused line for A4, the accepted line of A4b',
				run: async (): Promise<Seen> => {
					const stranded = await strandedLotOf({ accepted: true })
					retireByHand({ stranded })

					const result = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

					const lines = linesOf(result.output)
					return {
						observed: {
							exitCode: result.exitCode,
							refusedA4: lines.filter((line) => line.startsWith(`refused  ${A4_LABEL}`)),
							acceptedA4b: lines.filter((line) => line === `accepted  ${A4B_LABEL}`),
						},
						expected: { exitCode: 0, refusedA4: [], acceptedA4b: [`accepted  ${A4B_LABEL}`] },
					}
				},
			},
			{
				row: 'G3: A4 put back under its old name, same body, holding only retired receipts → tdd green refuses it for want of a red receipt: it needs its own red',
				run: async (): Promise<Seen> => {
					const stranded = await readdedLotOf({ accepted: true })
					fixProduction({ stranded })

					const result = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

					const lines = linesOf(result.output)
					return {
						observed: {
							exitCode: result.exitCode,
							refusedA4: lines.filter((line) => line === `refused  ${A4_LABEL}  ${NO_RED_RECEIPT}`)
								.length,
							greenA4: lines.filter((line) => line.startsWith(`green  ${A4_LABEL}`)).length,
						},
						expected: { exitCode: 1, refusedA4: 1, greenA4: 0 },
					}
				},
			},
			{
				row: 'G4: the left-file refusal → names `lot gone <case> <reason> --by` and --lot beside lot moved',
				run: async (): Promise<Seen> => ({
					observed: ROUTE_WORDS.filter((word) => !GREEN_BALANCE_REASONS.leftFile.includes(word)),
					expected: [],
				}),
			},
		])('$row', async ({ run }) => {
			const { observed, expected } = await run()
			expect(observed).toEqual(expected)
		})
	},
)
