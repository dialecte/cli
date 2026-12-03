/**
 * The routes `lot accept --by` names for a signer that is no person (design B1.3): a lot session or a station signs
 * without `--by`, in the lot's worktree; an orchestrator hands a case with no engine evidence to a person, from the main
 * checkout. Each line carries the case and the reason shell-quoted and writes nothing.
 */
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { runCliProcess } from '../../test/forged-cli-run.ts'
import { addRoundOf, landingLotOf } from '../../test/landing-lot.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const CASE = 'src/add.test.ts::add > one plus two'
const REASON = 'passes on the base too'

/** `lot accept` signed `by`, run from `cwd`, and whether it wrote any evidence of the lot. */
async function signedFrom(params: {
	lot: LandingLot
	cwd: string
	by: string
	testCase?: string
	reason?: string
}) {
	const { lot } = params
	const result = await lotCommand({
		cwd: params.cwd,
		argv: [
			'accept',
			params.testCase ?? CASE,
			params.reason ?? REASON,
			'--by',
			params.by,
			'--lot',
			lot.name,
		],
	})

	return {
		exitCode: result.exitCode,
		output: result.output,
		written:
			existsSync(join(lot.lotFolder, 'accepts.jsonl')) || existsSync(join(lot.worktree, LOT_FILE)),
	}
}

describe(
	'lot accept --by lot-session: the route in the lot worktree',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('from the lot worktree -> the "here" route: no cd to where the reader already is', async () => {
			const lot = landingLotOf()

			await expect(signedFrom({ lot, cwd: lot.worktree, by: 'lot-session' })).resolves.toEqual({
				exitCode: 2,
				output: `lot accept --by lot-session: a lot session accepts without --by, here: npx --no-install dialecte lot accept ${shellWord(CASE)} ${shellWord(REASON)}`,
				written: false,
			})
		})

		it("from the main checkout -> the route cds to the lot's worktree", async () => {
			const lot = landingLotOf()

			await expect(
				signedFrom({ lot, cwd: realpathSync(lot.repository.root), by: 'lot-session' }),
			).resolves.toEqual({
				exitCode: 2,
				output: `lot accept --by lot-session: a lot session accepts without --by, in the lot's worktree: cd ${lot.worktree} && npx --no-install dialecte lot accept ${shellWord(CASE)} ${shellWord(REASON)}`,
				written: false,
			})
		})

		it('from a review throwaway -> the route cds to the lot worktree: a throwaway is no place a plain accept runs', async () => {
			const lot = landingLotOf()

			await expect(
				signedFrom({ lot, cwd: addRoundOf({ lot, round: 1 }), by: 'lot-session' }),
			).resolves.toEqual({
				exitCode: 2,
				output: `lot accept --by lot-session: a lot session accepts without --by, in the lot's worktree: cd ${lot.worktree} && npx --no-install dialecte lot accept ${shellWord(CASE)} ${shellWord(REASON)}`,
				written: false,
			})
		})

		it('a station signer, written as the reader typed it, from the lot worktree -> the "here" route naming the signer as written', async () => {
			const lot = landingLotOf()

			await expect(signedFrom({ lot, cwd: lot.worktree, by: 'Test-Writer' })).resolves.toEqual({
				exitCode: 2,
				output: `lot accept --by Test-Writer: a lot session accepts without --by, here: npx --no-install dialecte lot accept ${shellWord(CASE)} ${shellWord(REASON)}`,
				written: false,
			})
		})

		it('a case and a reason with spaces and a quote -> each shell-quoted in the line', async () => {
			const lot = landingLotOf()
			const testCase = 'src/add.test.ts::add > two words'
			const reason = "it's the base's own proof"

			const result = await signedFrom({
				lot,
				cwd: lot.worktree,
				by: 'lot-session',
				testCase,
				reason,
			})

			expect(result.output).toBe(
				`lot accept --by lot-session: a lot session accepts without --by, here: npx --no-install dialecte lot accept ${shellWord(testCase)} ${shellWord(reason)}`,
			)
			expect(result.output).toContain(`'it'\\''s the base'\\''s own proof'`)
		})

		it("a simulated lot, from its repository -> the line names the lot's repository, no worktree", async () => {
			const lot = createStationLot({ simulated: true })

			const result = await lotCommand({
				cwd: lot.cwd,
				argv: ['accept', CASE, REASON, '--by', 'lot-session', '--lot', lot.name],
			})

			expect({ ...result, written: existsSync(join(lot.lotFolder, 'accepts.jsonl')) }).toEqual({
				written: false,
				exitCode: 2,
				output: `lot accept --by lot-session: a lot session accepts without --by, in the lot's repository: cd ${lot.cwd} && npx --no-install dialecte lot accept ${shellWord(CASE)} ${shellWord(REASON)}`,
			})
		})
	},
)

describe(
	'lot accept --by orchestrator: the route to a person',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		/** The line of the person route: the main checkout the person signs from, the placeholder for the person. */
		function personRoute(params: { who: string; lot: LandingLot }): string {
			return `lot accept --by ${params.who}: a case with no engine evidence is accepted by a person, from the main checkout: cd ${realpathSync(params.lot.repository.root)} && npx --no-install dialecte lot accept ${shellWord(CASE)} ${shellWord(REASON)} --by <person> --lot ${params.lot.name}`
		}

		for (const where of ['main', 'worktree', 'round'] as const)
			it(`from ${where === 'main' ? 'the main checkout' : where === 'round' ? 'a -round-1 throwaway' : 'the lot worktree'} -> the person route with --by <person> --lot <lot>`, async () => {
				const lot = landingLotOf()
				const cwd =
					where === 'main'
						? realpathSync(lot.repository.root)
						: where === 'round'
							? addRoundOf({ lot, round: 1 })
							: lot.worktree

				await expect(signedFrom({ lot, cwd, by: 'orchestrator' })).resolves.toEqual({
					exitCode: 2,
					output: personRoute({ who: 'orchestrator', lot }),
					written: false,
				})
			})

		it('the orchestrator in another casing -> the same route, the signer as written', async () => {
			const lot = landingLotOf()

			await expect(
				signedFrom({ lot, cwd: realpathSync(lot.repository.root), by: 'ORCHESTRATOR' }),
			).resolves.toEqual({
				exitCode: 2,
				output: personRoute({ who: 'ORCHESTRATOR', lot }),
				written: false,
			})
		})
	},
)

describe(
	'lot accept --by through the spawned cli: the global signer check steps aside',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it("--by orchestrator from the lot's worktree -> the person route, not the --by lot-session line; nothing written", async () => {
			const lot = landingLotOf()

			const run = await runCliProcess({
				cwd: lot.worktree,
				argv: ['lot', 'accept', CASE, REASON, '--by', 'orchestrator', '--lot', lot.name],
				timeout: 60_000,
			})

			expect({
				exitCode: run.exitCode,
				stdout: run.stdout.trim(),
				stderr: run.stderr.trim(),
				written:
					existsSync(join(lot.lotFolder, 'accepts.jsonl')) ||
					existsSync(join(lot.worktree, LOT_FILE)),
			}).toEqual({
				exitCode: 2,
				stdout: '',
				stderr: `lot accept --by orchestrator: a case with no engine evidence is accepted by a person, from the main checkout: cd ${realpathSync(lot.repository.root)} && npx --no-install dialecte lot accept ${shellWord(CASE)} ${shellWord(REASON)} --by <person> --lot ${lot.name}`,
				written: false,
			})
		})
	},
)
