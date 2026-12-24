/**
 * `tdd green`, `tdd status` and the commit hook over a red-receipted test file that left the lot's change: green exits
 * 1 with the refused lines, status prints them (exit 0) and `--json` names the case with the reason `left-change`, the
 * hook fails at tdd.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import {
	LEFT_CHANGE_REASON,
	NEW_CASE_NAME,
	NEW_FILE,
	NEW_LABEL,
	UNRELATED_FILE,
	UNRELATED_TEXT,
} from '../../test/left-change-lot.constants.ts'
import {
	baseFileGlobbedOutLotOf,
	expectedRefusalsOf,
	leftChangeRefusalsOf,
	newFileDeletedLotOf,
	newFileGlobbedOutLotOf,
	restoredLotOf,
} from '../../test/left-change-lot.ts'
import { A4_CASE, TDD_FAIL_PREFIX } from '../../test/orphaned-reds-lot.constants.ts'
import { A4_LABEL } from '../../test/retire-lot.constants.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { unaccountedOf } from '../../test/status-json.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { linesOf } from '../lib/print/print.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type ReaderRow = {
	id: string
	title: string
	lotOf: () => Promise<StrandedLot>
	label: string
	testCase: { file: string; name: string; project: string }
}

const DELETED = {
	title: 'a new file deleted whole after its red',
	lotOf: () => newFileDeletedLotOf(),
	label: NEW_LABEL,
	testCase: { file: NEW_FILE, name: NEW_CASE_NAME, project: '' },
}
const RESTORED = {
	title: 'a base file restored byte for byte after its red',
	lotOf: restoredLotOf,
	label: A4_LABEL,
	testCase: A4_CASE,
}

const GLOBBED_NEW = {
	title: 'a present new file the package test globs no longer match',
	lotOf: newFileGlobbedOutLotOf,
	label: NEW_LABEL,
	testCase: { file: NEW_FILE, name: NEW_CASE_NAME, project: '' },
}
const GLOBBED_BASE = {
	title: 'a changed base file the package test globs no longer match',
	lotOf: baseFileGlobbedOutLotOf,
	label: A4_LABEL,
	testCase: A4_CASE,
}

const GREEN_ROWS: ReaderRow[] = [
	{ id: 'G-2', ...DELETED },
	{ id: 'G-6', ...RESTORED },
	{ id: 'G-17g', ...GLOBBED_NEW },
	{ id: 'G-17bg', ...GLOBBED_BASE },
]
const STATUS_ROWS: ReaderRow[] = [
	{ id: 'G-3', ...DELETED },
	{ id: 'G-3b', ...RESTORED },
]

describe(
	'tdd green and tdd status over a red whose file left the change',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(GREEN_ROWS)(
			'$id: $title → tdd green exits 1 with the refused left-change line, both routes named',
			async (row) => {
				const stranded = await row.lotOf()

				const green = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

				expect({
					exitCode: green.exitCode,
					refused: leftChangeRefusalsOf(linesOf(green.output)),
				}).toEqual({ exitCode: 1, refused: expectedRefusalsOf([row.label]) })
			},
		)

		it.each(STATUS_ROWS)(
			'$id: $title → tdd status prints the refused line, exit 0; --json unaccounted names the case left-change',
			async (row) => {
				const stranded = await row.lotOf()

				const status = await tddIn({ cwd: stranded.lot.worktree, argv: ['status'] })
				const json = await tddIn({ cwd: stranded.lot.worktree, argv: ['status', '--json'] })

				expect({
					exitCode: status.exitCode,
					refused: leftChangeRefusalsOf(linesOf(status.output)),
					unaccounted: unaccountedOf(json.output),
				}).toEqual({
					exitCode: 0,
					refused: expectedRefusalsOf([row.label]),
					unaccounted: [{ testCase: row.testCase, reason: LEFT_CHANGE_REASON }],
				})
			},
		)
	},
)

describe(
	'the commit hook over a red whose file left the change',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('G-4: a new file red then deleted, an unrelated file staged → exit 1, FAIL at tdd, the refused left-change line', async () => {
			const stranded = await newFileDeletedLotOf()
			const root = stranded.lot.worktree
			writeFiles({ root, files: { [UNRELATED_FILE]: UNRELATED_TEXT } })
			git({ root, args: ['add', '-A'] })

			const result = await runHookIn({ cwd: root })

			const lines = linesOf(result.output)
			expect({
				exitCode: result.exitCode,
				failedAtTdd: lines.some((line) => line.startsWith(TDD_FAIL_PREFIX)),
				refused: leftChangeRefusalsOf(lines),
			}).toEqual({
				exitCode: 1,
				failedAtTdd: true,
				refused: expectedRefusalsOf([NEW_LABEL]),
			})
		})
	},
)
