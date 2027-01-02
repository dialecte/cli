/** A `tdd green` whose run fails as a whole reads the ledger as the other judging readers do: less the voided receipts. */
import { rmSync } from 'node:fs'
import { basename, join } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { breakHook, green, lastReceiptOf, refusals } from '../../test/failed-green-run-workspace.ts'
import * as fixture from '../../test/failed-green-run.constants.ts'
import {
	A4_CALL,
	A4_LABEL,
	A4_RED_AT,
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_FIXED,
	RETIRE_PRODUCTION,
	SUM_CALL,
	SUM_LABEL,
} from '../../test/retire-lot.constants.ts'
import { retireTestOf, retireWordsOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { SOURCE_GREEN_AT } from '../../test/voided-lot.constants.ts'
import { retireAs, voidA4 } from '../../test/voided-lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(() => {
	vi.unstubAllEnvs()
})

/** The file of `add` with a `beforeAll` that throws once `breakHook` is called. */
const HOOKED_ADD_TEST = [
	retireTestOf([SUM_CALL, A4_CALL]),
	"import { beforeAll } from 'vitest'",
	`beforeAll(() => { if (process.env.${fixture.BREAK_VARIABLE}) throw new Error('setup broke') })`,
	'',
].join('\n')

const HOOK_LINE = `${RETIRE_FILE}: Error: setup broke (${RETIRE_FILE}:9)`

const MOVED_ADD_FILE = 'src/dataflow/moved.test.ts'

const SUM_NAME = SUM_LABEL.slice(`${RETIRE_FILE}::`.length)
const A4_NAME = A4_LABEL.slice(`${RETIRE_FILE}::`.length)

/** The lot whose base holds the buggy production and `committed`, its worktree holding `rebuilt`. */
async function hookedLotOf(params: {
	committed: Record<string, string>
	rebuilt: Record<string, string>
}): Promise<StrandedLot> {
	const lot = await rebuiltLot({
		committed: { [RETIRE_PRODUCTION]: RETIRE_BUGGY, ...params.committed },
		source: { canned: true },
		rebuilt: params.rebuilt,
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4_RED_AT })
	return { lot, name: basename(lot.lotFolder) }
}

/** A green run that fails as a whole: its first and last printed lines, and the receipts it added. */
async function failedGreenOf(stranded: StrandedLot) {
	breakHook()
	const { exitCode, lines, added } = await green({ root: stranded.lot.worktree })
	return { exitCode, first: lines[0], last: lines.at(-1), added }
}

describe(
	'tdd green on a run that failed as a whole, with a voided red',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('a case red, then green, then its red voided → not refused, not counted', async () => {
			const stranded = await hookedLotOf({
				committed: {},
				rebuilt: { [RETIRE_FILE]: HOOKED_ADD_TEST },
			})
			const root = stranded.lot.worktree
			writeFiles({ root, files: { [RETIRE_PRODUCTION]: RETIRE_FIXED } })
			await tddIn({ cwd: root, argv: ['green'], now: SOURCE_GREEN_AT })
			expect(lastReceiptOf({ root, name: A4_NAME })).toMatchObject({ kind: 'green' })
			const voided = await voidA4({ stranded })
			expect(voided.exitCode).toBe(0)

			breakHook()

			const run = await green({ root })

			expect(run).toEqual({
				exitCode: 1,
				lines: [fixture.UNEXPLAINED, HOOK_LINE],
				added: [],
			})
		})

		it('a file moved with its bytes, its last receipt a voided red at those bytes → refused', async () => {
			const stranded = await hookedLotOf({
				committed: { [RETIRE_FILE]: HOOKED_ADD_TEST },
				rebuilt: { [MOVED_ADD_FILE]: HOOKED_ADD_TEST },
			})
			const root = stranded.lot.worktree
			expect(lastReceiptOf({ root, name: A4_NAME })).toMatchObject({
				kind: 'red',
				file: MOVED_ADD_FILE,
			})
			const voided = await retireAs({
				retireVerb: 'voided',
				cwd: stranded.lot.start.repository,
				words: retireWordsOf({ stranded, testCase: `${MOVED_ADD_FILE}::${A4_NAME}` }),
			})
			expect(voided).toMatchObject({ exitCode: 0 })
			// the void is taken while the moved file is still a new file of the change: then its source goes
			rmSync(join(root, RETIRE_FILE))
			writeFiles({ root, files: { [RETIRE_PRODUCTION]: RETIRE_FIXED } })

			const run = await failedGreenOf(stranded)

			expect(run).toEqual({
				exitCode: 1,
				first: fixture.UNEXPLAINED,
				last: fixture.failedRunLine(2),
				added: refusals({ names: [A4_NAME, SUM_NAME], reason: fixture.FAILED_REASON }),
			})
		})
	},
)
