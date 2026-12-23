/**
 * The lot verbs resolve the case id they are given (design CID-1 step 3): `lot accept`, `revised`, `moved` and `gone`
 * read a written id against the cases each knows, store the canonical label, and refuse an id that names none with the
 * nearest whole ids, writing nothing. Every state is built with the real verbs (`tdd red`, `lot station`, `lot accept`).
 */
import { basename } from 'node:path'

import {
	LOT_BUGGY,
	LOT_DONE,
	LOT_DOUBLE_CALL,
	LOT_DOUBLE_CASE,
	LOT_FILE_TEST,
	LOT_PERSON,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import { addTestOf, existingBehaviourLot } from '../../test/accept-standing-lot.ts'
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../test/carry-workspace.constants.ts'
import {
	CASE_ID_REASON,
	CURLY_OTHER_QUOTED_CASE,
	CURLY_QUOTED_CASE,
	CUT_CASE,
	LONG_CALL,
	LONG_CASE,
	ONE_PROJECT_CONFIG,
	OTHER_QUOTED_CALL,
	OTHER_QUOTED_CASE,
	QUOTED_CALL,
	QUOTED_CASE,
	VERB_AT,
} from '../../test/lot-case-id.constants.ts'
import {
	declaredCasesOf,
	declaredListOf,
	startTestWriter,
	storeCasesOf,
	unknownLineOf,
	writtenOf,
} from '../../test/lot-case-id.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { A4B_LABEL, A4_LABEL, SUM_LABEL } from '../../test/retire-lot.constants.ts'
import { stateOf, strandedLotOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { readRevisions } from '../lib/tdd/lot-declaration.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

// the workspaces stub XDG_STATE_HOME into the test's folder (createBriefWorkspace); restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const REASON = CASE_ID_REASON

/** `--by <person> --lot <lot>`: a person's signature of the lot's verb, run from its main repository. */
function signatureOf(lot: RebuiltLot): string[] {
	return ['--by', LOT_PERSON, '--lot', basename(lot.lotFolder)]
}

/** A lot on the buggy production whose worktree adds `calls` to the sum case; its `tdd red` ran. */
async function redLotOf(calls: string[]): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: { [LOT_PRODUCTION]: LOT_BUGGY, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
		source: { canned: true },
		rebuilt: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, ...calls]) },
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	return lot
}

describe(
	'lot verbs resolve the case id they are given',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it("3.1 lot accept with the whole id, with a curly-quoted id, and a person's accept of a curly-quoted id, after a red → each entry and store line under the canonical label", async () => {
			const lot = await existingBehaviourLot()
			writeFiles({
				root: lot.worktree,
				files: {
					[LOT_FILE_TEST]: addTestOf([
						LOT_SUM_CALL,
						LOT_DOUBLE_CALL,
						QUOTED_CALL,
						OTHER_QUOTED_CALL,
					]),
				},
			})
			await tddIn({ cwd: lot.worktree, argv: ['red'] })

			const exits: number[] = []
			for (const written of [LOT_DOUBLE_CASE, CURLY_QUOTED_CASE]) {
				const accepted = await lotCommand({
					cwd: lot.worktree,
					argv: ['accept', written, REASON],
					now: TDD_NOW,
				})
				exits.push(accepted.exitCode)
			}
			const signed = await lotCommand({
				cwd: lot.start.repository,
				argv: ['accept', CURLY_OTHER_QUOTED_CASE, REASON, ...signatureOf(lot)],
				now: TDD_NOW,
			})
			exits.push(signed.exitCode)

			const canonical = [LOT_DOUBLE_CASE, QUOTED_CASE, OTHER_QUOTED_CASE]
			expect({
				exits,
				entries: declaredCasesOf({ lot, list: 'accept' }),
				store: storeCasesOf({ lot, file: STORE_FILES.accepts, key: 'case' }),
			}).toEqual({ exits: [0, 0, 0], entries: canonical, store: canonical })
		})

		/** One verb given the cut id of the long case, which holds a red: where it runs, its words, what it runs first. */
		type CutRow = {
			verb: string
			given?: (lot: RebuiltLot) => number
			cwd: (lot: RebuiltLot) => string
			argv: (lot: RebuiltLot) => string[]
		}

		it.each<CutRow>([
			{
				verb: 'accept',
				cwd: (lot) => lot.worktree,
				argv: () => ['accept', CUT_CASE, REASON],
			},
			{
				verb: 'accept --by',
				cwd: (lot) => lot.start.repository,
				argv: (lot) => ['accept', CUT_CASE, REASON, ...signatureOf(lot)],
			},
			{
				verb: 'revised',
				given: startTestWriter,
				cwd: (lot) => lot.worktree,
				argv: () => ['revised', CUT_CASE, REASON],
			},
			{
				verb: 'moved, its to',
				cwd: (lot) => lot.worktree,
				argv: () => ['moved', LONG_CASE, CUT_CASE, REASON],
			},
			{
				verb: 'gone',
				cwd: (lot) => lot.start.repository,
				argv: (lot) => ['gone', CUT_CASE, REASON, ...signatureOf(lot)],
			},
		])(
			'3.2 lot $verb with a cut id the ledger does not hold → exit 2, no such case id, the whole id first among the nearest, nothing written',
			async (row) => {
				const lot = await redLotOf([LOT_DOUBLE_CALL, LONG_CALL])
				const given = row.given?.(lot) ?? 0
				const before = writtenOf(lot)

				const result = await lotCommand({ cwd: row.cwd(lot), argv: row.argv(lot), now: VERB_AT })

				expect({
					given,
					exitCode: result.exitCode,
					output: result.output,
					written: writtenOf(lot),
				}).toEqual({
					given: 0,
					exitCode: 2,
					output: expect.stringContaining(
						unknownLineOf({ written: CUT_CASE, nearest: [LONG_CASE] }),
					),
					written: before,
				})
			},
		)

		it('3.4 lot revised with a curly-quoted id, and with an id with no suffix, in a file a named project runs → each entry and store line canonical, each revision verified', async () => {
			const lot = await rebuiltLot({
				committed: {
					'vitest.config.ts': ONE_PROJECT_CONFIG,
					[LOT_PRODUCTION]: LOT_DONE,
					[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]),
				},
				source: { canned: true },
				rebuilt: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_DOUBLE_CALL, QUOTED_CALL]) },
				from: false,
			})
			const started = startTestWriter(lot)

			const exits: number[] = []
			for (const written of [`${CURLY_QUOTED_CASE} [unit]`, LOT_DOUBLE_CASE]) {
				const revised = await lotCommand({
					cwd: lot.worktree,
					argv: ['revised', written, REASON],
					now: VERB_AT,
				})
				exits.push(revised.exitCode)
			}

			const canonical = [`${QUOTED_CASE} [unit]`, `${LOT_DOUBLE_CASE} [unit]`]
			expect({
				started,
				exits,
				entries: declaredCasesOf({ lot, list: 'revised' }),
				store: storeCasesOf({ lot, file: STORE_FILES.revisions, key: 'entry' }),
				read: readRevisions({ root: lot.worktree, lotFolder: lot.lotFolder }),
			}).toEqual({
				started: 0,
				exits: [0, 0],
				entries: canonical,
				store: canonical,
				read: canonical.map((label) => ({ case: label, reason: REASON })),
			})
		})

		it("3.4 lot moved from a red to a curly-quoted id with no suffix → the moved entry's to holds the case's own quotes", async () => {
			const lot = await redLotOf([LONG_CALL, QUOTED_CALL])

			const moved = await lotCommand({
				cwd: lot.worktree,
				argv: ['moved', LONG_CASE, CURLY_QUOTED_CASE, REASON],
				now: VERB_AT,
			})

			expect({
				exitCode: moved.exitCode,
				moved: declaredListOf({ lot, list: 'moved' }),
			}).toEqual({
				exitCode: 0,
				moved: [{ from: LONG_CASE, to: QUOTED_CASE, reason: REASON }],
			})
		})

		it.each([
			{
				verb: 'gone',
				written: A4B_LABEL,
				cwd: (lot: RebuiltLot) => lot.start.repository,
				argv: (lot: RebuiltLot) => ['gone', A4B_LABEL, REASON, ...signatureOf(lot)],
			},
			{
				verb: 'moved',
				written: SUM_LABEL,
				cwd: (lot: RebuiltLot) => lot.worktree,
				argv: () => ['moved', SUM_LABEL, A4B_LABEL, REASON],
			},
		])(
			'3.5 lot $verb naming a case of the change with no red → exit 2, no such case id, the nearest among the reds, nothing written',
			async (row) => {
				const stranded = await strandedLotOf({ accepted: false })
				const before = stateOf({ stranded })

				const result = await lotCommand({
					cwd: row.cwd(stranded.lot),
					argv: row.argv(stranded.lot),
					now: VERB_AT,
				})

				expect({
					exitCode: result.exitCode,
					output: result.output,
					state: stateOf({ stranded }),
				}).toEqual({
					exitCode: 2,
					output: expect.stringContaining(
						unknownLineOf({ written: row.written, nearest: [A4_LABEL] }),
					),
					state: before,
				})
			},
		)
	},
)
