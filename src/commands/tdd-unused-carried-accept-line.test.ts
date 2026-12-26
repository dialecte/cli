/**
 * An accept carried along a move to a case that is in no file of the change: the gate's unused-accept line names the
 * entry the lot file holds (the source), so `--remove` drops what is there.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { lotCommand } from '../../test/lot-command.ts'
import {
	A4B_ACCEPT_AT,
	A4B_ACCEPTED_AT,
	A4B_CALL,
	A4_CALL,
	A4B_REFUSED_AT,
	ACCEPT_A4B_REASON,
	MOVE_REASON,
	RETIRE_FILE,
	RETIRE_FIXED,
	RETIRE_PRODUCTION,
	SPLIT_FROM_FILE,
	SPLIT_FROM_LABEL,
	SPLIT_TO_LABEL,
	SUM_CALL,
} from '../../test/retire-lot.constants.ts'
import { retireTestOf } from '../../test/retire-lot.ts'
import { VITEST_START_BOUND_MS } from '../../test/test-timing.constants.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { checkTddReceipts } from '../lib/tdd/check-tdd-receipts.ts'
import { ACCEPT_REASON_PREFIXES, UNUSED_ENTRY_REMOVE } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'the unused accept line of a carried entry, A kept in the lot file',
	// lot start, two tdd red runs and the lot accept of the setup, then the check: up to ten starts
	{ timeout: 10 * VITEST_START_BOUND_MS },
	() => {
		it('A accepted, moved to C, C in no file of the change → the line names A, the entry the lot file holds', async () => {
			const lot = await rebuiltLot({
				committed: { [RETIRE_PRODUCTION]: RETIRE_FIXED, [RETIRE_FILE]: retireTestOf([SUM_CALL]) },
				source: { canned: true },
				rebuilt: { [SPLIT_FROM_FILE]: retireTestOf([A4B_CALL]) },
				from: false,
			})
			const { worktree } = lot
			await tddIn({ cwd: worktree, argv: ['red'], now: A4B_REFUSED_AT })
			await lotCommand({
				cwd: worktree,
				argv: ['accept', SPLIT_FROM_LABEL, ACCEPT_A4B_REASON],
				now: A4B_ACCEPT_AT,
			})
			await tddIn({ cwd: worktree, argv: ['red'], now: A4B_ACCEPTED_AT })
			rmSync(join(worktree, SPLIT_FROM_FILE))
			// a case of another file changes, so the change holds test code once A's file is gone
			writeFileSync(join(worktree, RETIRE_FILE), retireTestOf([SUM_CALL, A4_CALL]))
			const lotFile = join(worktree, '.dialecte/lot.json')
			const declared = JSON.parse(readFileSync(lotFile, 'utf8')) as Record<string, unknown>
			writeFileSync(
				lotFile,
				JSON.stringify({
					...declared,
					moved: [{ from: SPLIT_FROM_LABEL, to: SPLIT_TO_LABEL, reason: MOVE_REASON }],
				}),
			)

			const check = await checkTddReceipts({
				root: worktree,
				packageJson: readPackageJson(worktree),
				measureLot: true,
			})

			expect(
				[...(check.lines ?? []), ...(check.details ?? [])].filter((line) =>
					line.includes('unused accept'),
				),
			).toEqual([
				`unused accept  ${SPLIT_FROM_LABEL}  no case of the change has that name (${ACCEPT_REASON_PREFIXES.base}${ACCEPT_A4B_REASON})${UNUSED_ENTRY_REMOVE.replace('{list}', 'accept').replace('{entry}', `'${SPLIT_FROM_LABEL}'`)}`,
			])
		})
	},
)
