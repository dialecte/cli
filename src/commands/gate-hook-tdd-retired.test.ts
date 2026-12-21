/**
 * The commit hook and the gate's tdd step over a lot holding a retired red: an orphaned red the person retired changes
 * nothing for them (a case gone from its file is judged by neither); the same name put back with only retired receipts
 * has no proof, so both refuse it.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import { readdedLotOf } from '../../test/retire-lot-readded.ts'
import { A4_LABEL, A4B_LABEL } from '../../test/retire-lot.constants.ts'
import { retireByHand, strandedLotOf } from '../../test/retire-lot.ts'
import { git } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { linesOf } from '../lib/print/print.ts'
import { checkTddReceipts } from '../lib/tdd/check-tdd-receipts.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** What a row saw and what it must have seen. */
type Seen = { observed: unknown; expected: unknown }

const TDD_OK_PREFIX = 'ok    tdd'
const TDD_FAIL_PREFIX = 'FAIL  tdd'

/** The hook over the lot's worktree with everything staged, as a commit would run it. */
async function hookOver(stranded: StrandedLot) {
	const root = stranded.lot.worktree
	git({ root, args: ['add', '-A'] })
	return runHookIn({ cwd: root })
}

/** The gate's tdd step as it reads the lot's worktree: its status, its judged labels, and whether A4 is in its text. */
async function stepOver(stranded: StrandedLot) {
	const root = stranded.lot.worktree
	const check = await checkTddReceipts({
		root,
		packageJson: readPackageJson(root),
		measureLot: true,
	})
	const judged = check.cases?.map((line) => [line.label, line.status]) ?? []
	return {
		status: check.status,
		a4Judged: judged.filter(([label]) => label === A4_LABEL).map(([, status]) => status),
		a4InText: [...(check.lines ?? []), ...(check.details ?? [])].some((line) =>
			line.includes(A4_LABEL),
		),
	}
}

describe(
	'the commit hook and the gate tdd step with the retirements of the lot store',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{
				row: 'H1: A4b accepted, A4 retired, the lot run through tdd green → the hook passes, its tdd step names no A4',
				run: async (): Promise<Seen> => {
					const stranded = await strandedLotOf({ accepted: true })
					retireByHand({ stranded })
					const green = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

					const result = await hookOver(stranded)

					const lines = linesOf(result.output)
					return {
						observed: {
							greenRan: green.output.includes(A4B_LABEL),
							exitCode: result.exitCode,
							tddOk: lines.filter((line) => line.startsWith(TDD_OK_PREFIX)).length,
							a4Lines: lines.filter((line) => line.includes(A4_LABEL)),
						},
						expected: { greenRan: true, exitCode: 0, tddOk: 1, a4Lines: [] },
					}
				},
			},
			{
				row: 'H2: the re-added A4 (same body) holding only retired receipts → the hook exits 1 at tdd, the case line of A4 is `missing receipt`',
				run: async (): Promise<Seen> => {
					const stranded = await readdedLotOf({ accepted: true })

					const result = await hookOver(stranded)

					const lines = linesOf(result.output)
					return {
						observed: {
							exitCode: result.exitCode,
							failedAtTdd: lines.some((line) => line.startsWith(TDD_FAIL_PREFIX)),
							a4MissingReceipt: lines.filter((line) =>
								line.startsWith(`missing receipt  ${A4_LABEL}`),
							).length,
						},
						expected: { exitCode: 1, failedAtTdd: true, a4MissingReceipt: 1 },
					}
				},
			},
			{
				// the 'without retirement' half pins today's gap: the gate's tdd step is silent on an orphaned red (Q6, GB-3), which GB-2/GB-3 is expected to flip
				row: "H3: the gate tdd step over the lot of H1, without then with the retirement → passed both times, A4 in no case line and no finding (the without half is today's gap, GB-3)",
				run: async (): Promise<Seen> => {
					const stranded = await strandedLotOf({ accepted: true })
					const without = await stepOver(stranded)
					retireByHand({ stranded })
					const withRetirement = await stepOver(stranded)

					const silent = { status: 'passed', a4Judged: [], a4InText: false }
					return { observed: [without, withRetirement], expected: [silent, silent] }
				},
			},
			{
				row: 'H4: the gate tdd step over the re-added A4 (same body) holding only retired receipts → A4 judged missing receipt, not passed',
				run: async (): Promise<Seen> => {
					const stranded = await readdedLotOf({ accepted: true })

					const step = await stepOver(stranded)

					return {
						observed: { passed: step.status === 'passed', a4Judged: step.a4Judged },
						expected: { passed: false, a4Judged: ['missing receipt'] },
					}
				},
			},
		])('$row', async ({ run }) => {
			const { observed, expected } = await run()
			expect(observed).toEqual(expected)
		})
	},
)
