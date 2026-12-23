/**
 * Pins, not red rows: both pass on the lot base. They hold that an open lot whose ledger holds a red under a cut name
 * has a route to the whole id through the existing verbs (design section 3.6), with no code that knows a cut id.
 * The fixture is built with the real verbs: a case's red is recorded under its cut title, then the same file, with
 * nothing written, reports the case under its whole title (the title is read from the environment), so the red's hash
 * is that of the cut name and the unchanged call.
 */
import {
	LOT_DONE,
	LOT_FILE_TEST,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { GREEN_BALANCE_REASONS } from '../lib/tdd/green-books.constants.ts'
import { readMovedEntries } from '../lib/tdd/lot-declaration.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { MOVED_FROM } from '../lib/tdd/tdd.constants.ts'
import {
	OPEN_LOT_CUT_CASE,
	OPEN_LOT_CUT_TITLE,
	OPEN_LOT_DONE,
	OPEN_LOT_LATER_AT,
	OPEN_LOT_MOVED_AT,
	OPEN_LOT_PRODUCTION,
	OPEN_LOT_REASON,
	OPEN_LOT_RED_AT,
	OPEN_LOT_WHOLE_RED_AT,
	OPEN_LOT_STUB,
	OPEN_LOT_TITLE_VARIABLE,
	OPEN_LOT_TEST_FILE,
	OPEN_LOT_WHOLE_CASE,
	OPEN_LOT_WHOLE_TITLE,
} from './lot-case-id-open-lot.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'
import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

// the workspaces stub XDG_STATE_HOME into the test's folder (createBriefWorkspace), and each case sets the title
// variable; both restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/**
 * The test file: its one case takes its title from the environment, so the file is the same text whatever the case is
 * called, and the call (whose tokens a case's hash is made of) with it. This is how a case comes to be reported under a
 * shorter name than its file would give it: the file does not change, the reported name does.
 */
const TEST_FILE = [
	"import { twice } from './twice.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('twice', () => {",
	`\tit(process.env.${OPEN_LOT_TITLE_VARIABLE} ?? '', () => { expect(twice(2)).toBe(4) })`,
	'})',
	'',
].join('\n')

/** A lot whose ledger holds the case's red under its cut title, the case then reported under its whole title. */
async function lotWithCutRed(): Promise<RebuiltLot> {
	vi.stubEnv(OPEN_LOT_TITLE_VARIABLE, OPEN_LOT_CUT_TITLE)
	const lot = await rebuiltLot({
		committed: { [LOT_PRODUCTION]: LOT_DONE, [LOT_FILE_TEST]: `${LOT_SUM_CALL}\n` },
		source: { canned: true },
		rebuilt: {
			[OPEN_LOT_PRODUCTION]: OPEN_LOT_STUB,
			[OPEN_LOT_TEST_FILE]: TEST_FILE,
		},
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: OPEN_LOT_RED_AT })
	vi.stubEnv(OPEN_LOT_TITLE_VARIABLE, OPEN_LOT_WHOLE_TITLE)
	return lot
}

/** The `moved` entry the lot stores for the cut case. */
const MOVED_ENTRY = { from: OPEN_LOT_CUT_CASE, to: OPEN_LOT_WHOLE_CASE, reason: OPEN_LOT_REASON }

/** A case line of `tdd green`: the status padded to seven, two spaces, the label, then its detail when it has one. */
function caseLineOf(params: { status: string; label: string; detail?: string }): string {
	const line = `${params.status.padEnd(7)}  ${params.label}`
	return params.detail === undefined ? line : `${line}  ${params.detail}`
}

/** The kinds of the receipts the ledger holds for `label`, oldest first. */
function kindsOf(params: { root: string; label: string }): string[] {
	const ledger = readLedger(params.root)
	if ('failure' in ledger) return []
	return ledger.entries
		.filter(
			(entry): entry is TddReceipt =>
				entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === params.label,
		)
		.map((entry) => entry.kind)
}

describe(
	'an open lot holding a red under a cut name',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('pin: 3.7 a red under the cut name, lot moved to the whole id declared, then tdd red → the red carried to the whole id, and tdd green passes', async () => {
			const lot = await lotWithCutRed()
			const moved = await lotCommand({
				cwd: lot.worktree,
				argv: ['moved', OPEN_LOT_CUT_CASE, OPEN_LOT_WHOLE_CASE, OPEN_LOT_REASON],
				now: OPEN_LOT_MOVED_AT,
			})
			writeFiles({ root: lot.worktree, files: { [OPEN_LOT_PRODUCTION]: OPEN_LOT_DONE } })

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'], now: OPEN_LOT_LATER_AT })
			const green = await tddIn({ cwd: lot.worktree, argv: ['green'], now: OPEN_LOT_LATER_AT })

			expect({
				moved: moved.exitCode,
				red: red.output.trimEnd().split('\n'),
				receipts: kindsOf({ root: lot.worktree, label: OPEN_LOT_WHOLE_CASE }),
				cut: kindsOf({ root: lot.worktree, label: OPEN_LOT_CUT_CASE }),
				entries: readMovedEntries(lot.worktree),
				green: { exitCode: green.exitCode, lines: green.output.trimEnd().split('\n') },
			}).toEqual({
				moved: 0,
				red: [
					`${caseLineOf({ status: 'red', label: OPEN_LOT_WHOLE_CASE })}  ${fillMessage({ template: MOVED_FROM, values: { from: OPEN_LOT_CUT_CASE } })}  flags: moved`,
					`tdd red: 1 red, 0 unchanged, 0 kept, 0 accepted, 0 revised, 0 refused; frozen: ${OPEN_LOT_TEST_FILE}`,
				],
				receipts: ['red', 'green'],
				cut: ['red'],
				entries: [MOVED_ENTRY],
				green: {
					exitCode: 0,
					lines: [
						caseLineOf({ status: 'green', label: OPEN_LOT_WHOLE_CASE }),
						'tdd green: 1 green, 0 unchanged, 0 refused',
					],
				},
			})
		})

		it('pin: 3.8 a red under the cut name and the whole-name red recorded, then tdd green refused left-file; lot moved → tdd green passes, the whole-name red the proof', async () => {
			const lot = await lotWithCutRed()
			await tddIn({ cwd: lot.worktree, argv: ['red'], now: OPEN_LOT_WHOLE_RED_AT })
			writeFiles({ root: lot.worktree, files: { [OPEN_LOT_PRODUCTION]: OPEN_LOT_DONE } })

			const refused = await tddIn({ cwd: lot.worktree, argv: ['green'], now: OPEN_LOT_LATER_AT })
			const moved = await lotCommand({
				cwd: lot.worktree,
				argv: ['moved', OPEN_LOT_CUT_CASE, OPEN_LOT_WHOLE_CASE, OPEN_LOT_REASON],
				now: OPEN_LOT_LATER_AT,
			})
			const green = await tddIn({ cwd: lot.worktree, argv: ['green'], now: OPEN_LOT_LATER_AT })

			expect({
				refused: { exitCode: refused.exitCode, lines: refused.output.trimEnd().split('\n') },
				moved: moved.exitCode,
				green: { exitCode: green.exitCode, lines: green.output.trimEnd().split('\n') },
				receipts: kindsOf({ root: lot.worktree, label: OPEN_LOT_WHOLE_CASE }),
				cut: kindsOf({ root: lot.worktree, label: OPEN_LOT_CUT_CASE }),
				entries: readMovedEntries(lot.worktree),
			}).toEqual({
				refused: {
					exitCode: 1,
					lines: [
						caseLineOf({ status: 'green', label: OPEN_LOT_WHOLE_CASE }),
						caseLineOf({
							status: 'refused',
							label: OPEN_LOT_CUT_CASE,
							detail: GREEN_BALANCE_REASONS.leftFile,
						}),
						'tdd green: 1 green, 0 unchanged, 1 refused',
					],
				},
				moved: 0,
				green: {
					exitCode: 0,
					lines: [
						caseLineOf({ status: 'green', label: OPEN_LOT_WHOLE_CASE }),
						'tdd green: 1 green, 0 unchanged, 0 refused',
					],
				},
				receipts: ['red', 'green', 'green'],
				cut: ['red'],
				entries: [MOVED_ENTRY],
			})
		})
	},
)
