/**
 * A case id outside the lot's change (design CID-1 step 3, row 3.3; SM-1 rows l and t): `lot accept`, `revised` and
 * moved `to` naming a test file the change leaves alone print the outside-change line, and `lot accept` run outside the
 * lot's own worktree prints its own line; each exits 2 and writes nothing.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import {
	LOT_BUGGY,
	LOT_DOUBLE_CALL,
	LOT_DOUBLE_CASE,
	LOT_FILE_TEST,
	LOT_NEGATIVE_CALL,
	LOT_NEGATIVE_CASE,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import { addTestOf } from '../../test/accept-standing-lot.ts'
import { rebuiltLot, reviewThrowawayOf, tddIn } from '../../test/carry-tdd-workspace.ts'
import {
	CASE_ID_REASON,
	UNCHANGED_CASE,
	UNCHANGED_FILE,
	UNCHANGED_TEST,
	VERB_AT,
} from '../../test/lot-case-id.constants.ts'
import { startTestWriter, writtenOf } from '../../test/lot-case-id.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { CASE_ID_OUTSIDE_CHANGE } from '../lib/tdd/case-id.constants.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { ACCEPT_OUTSIDE_LOT_WORKTREE } from './lot.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

// the workspaces stub XDG_STATE_HOME into the test's folder (createBriefWorkspace); restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const REASON = CASE_ID_REASON

/** The files of the lot's worktree: the sum case, the double case (passing on the base) and the negative one (red). */
const WORKTREE_FILES = {
	[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_DOUBLE_CALL, LOT_NEGATIVE_CALL]),
}

const OUTSIDE_LINE = fillMessage({
	template: CASE_ID_OUTSIDE_CHANGE,
	values: { file: UNCHANGED_FILE },
})

/** One verb run outside the change: what it runs first, where it runs, its words, the line it must print. */
type OutsideRow = {
	name: string
	given?: (lot: RebuiltLot) => unknown
	cwd: (lot: RebuiltLot) => string
	argv: string[]
	line: string
}

describe('a case id outside the lot change', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each<OutsideRow>([
		{
			name: 'accept, an unchanged file',
			cwd: (lot) => lot.worktree,
			argv: ['accept', UNCHANGED_CASE, REASON],
			line: OUTSIDE_LINE,
		},
		{
			name: 'revised, an unchanged file',
			given: startTestWriter,
			cwd: (lot) => lot.worktree,
			argv: ['revised', UNCHANGED_CASE, REASON],
			line: OUTSIDE_LINE,
		},
		{
			name: 'moved to an unchanged file',
			given: (lot) => tddIn({ cwd: lot.worktree, argv: ['red'] }),
			cwd: (lot) => lot.worktree,
			argv: ['moved', LOT_NEGATIVE_CASE, UNCHANGED_CASE, REASON],
			line: OUTSIDE_LINE,
		},
		{
			name: 'accept in a review throwaway',
			cwd: (lot) => reviewThrowawayOf({ lot, files: WORKTREE_FILES }),
			argv: ['accept', LOT_DOUBLE_CASE, REASON],
			line: fillMessage({
				template: ACCEPT_OUTSIDE_LOT_WORKTREE,
				values: { case: shellWord(LOT_DOUBLE_CASE) },
			}),
		},
	])('3.3 lot $name → exit 2, its line, nothing written', async (row) => {
		const lot = await rebuiltLot({
			committed: {
				[LOT_PRODUCTION]: LOT_BUGGY,
				[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]),
				[UNCHANGED_FILE]: UNCHANGED_TEST,
			},
			source: { canned: true },
			rebuilt: WORKTREE_FILES,
			from: false,
		})
		await row.given?.(lot)
		const cwd = row.cwd(lot)
		const before = writtenOf(lot)

		const result = await lotCommand({ cwd, argv: row.argv, now: VERB_AT })

		expect({
			exitCode: result.exitCode,
			output: result.output,
			cwdLotFile: existsSync(join(cwd, LOT_FILE)),
			written: writtenOf(lot),
		}).toEqual({
			exitCode: 2,
			output: expect.stringContaining(row.line),
			cwdLotFile: false,
			written: before,
		})
	})
})
