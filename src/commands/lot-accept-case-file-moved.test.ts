/**
 * The listing verbs judge one case: its file is hashed before the verb's listing and compared before the write. A file
 * edited while the listing runs (a listed test file appends to it when collected, only while the environment names it:
 * no seam) refuses an agent accept, a person's accept and a case-form move with the case-file line and writes nothing;
 * an edit of another file refuses neither accept, and the accept line holds the hash taken before the listing.
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import {
	LOT_ACCEPT_REASON,
	LOT_DONE,
	LOT_DOUBLE_CALL,
	LOT_DOUBLE_CASE,
	LOT_FILE_TEST,
	LOT_NEGATIVE_CALL,
	LOT_PERSON,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import { addTestOf } from '../../test/accept-standing-lot.ts'
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { armCollectionEdit, writeCollectionEditFile } from '../../test/collection-edit.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { A4B_LABEL, A4_LABEL, RETIRE_FILE } from '../../test/retire-lot.constants.ts'
import { strandedLotOf } from '../../test/retire-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fileHashOf } from '../lib/tdd/accept-evidence.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const CASE_FILE_LINE = "the case's file changed during the run: retype the line"

/** A real lot whose worktree adds two cases that pass on its base, its `tdd red` run, and the editing test file in place. */
async function acceptableLot(): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: { [LOT_PRODUCTION]: LOT_DONE, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
		source: { canned: true },
		rebuilt: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_DOUBLE_CALL, LOT_NEGATIVE_CALL]) },
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	writeCollectionEditFile({ worktree: lot.worktree })
	return lot
}

/** The accept line the lot's store holds last, as parsed JSON; undefined when none. */
function lastAcceptLineOf(lot: RebuiltLot): Record<string, unknown> | undefined {
	const path = join(lot.lotFolder, 'accepts.jsonl')
	if (!existsSync(path)) return undefined
	const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean)
	return lines.length === 0
		? undefined
		: (JSON.parse(lines[lines.length - 1]) as Record<string, unknown>)
}

/** The accept as an agent (from the lot's worktree) or as a person (from main). */
const FORMS = [
	{
		form: 'an agent accept',
		call: (lot: RebuiltLot) => ({
			cwd: lot.worktree,
			argv: ['accept', LOT_DOUBLE_CASE, LOT_ACCEPT_REASON],
		}),
	},
	{
		form: "a person's accept",
		call: (lot: RebuiltLot) => ({
			cwd: lot.start.repository,
			argv: [
				'accept',
				LOT_DOUBLE_CASE,
				LOT_ACCEPT_REASON,
				'--by',
				LOT_PERSON,
				'--lot',
				basename(lot.lotFolder),
			],
		}),
	},
]

describe(
	'the case file compare of the listing verbs',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(FORMS)(
			'$form of a case whose file is edited during its listing → exit 1 with the case-file line, no accept line',
			async ({ call }) => {
				const lot = await acceptableLot()
				const linesBefore = lastAcceptLineOf(lot)
				armCollectionEdit({ target: join(lot.worktree, LOT_FILE_TEST) })

				const result = await lotCommand(call(lot))

				expect({
					exitCode: result.exitCode,
					line: result.output.includes(CASE_FILE_LINE),
					lastLine: lastAcceptLineOf(lot),
				}).toEqual({ exitCode: 1, line: true, lastLine: linesBefore })
			},
		)

		it('a case-form move whose to-case file is edited during its listing (writeCaseMove) → exit 1 with the case-file line, lot.json unchanged', async () => {
			const stranded = await strandedLotOf({ accepted: false })
			const { worktree } = stranded.lot
			writeCollectionEditFile({ worktree })
			const lotFile = join(worktree, LOT_FILE)
			const before = existsSync(lotFile) ? readFileSync(lotFile, 'utf8') : null
			armCollectionEdit({ target: join(worktree, RETIRE_FILE) })

			const result = await lotCommand({
				cwd: worktree,
				argv: ['moved', A4_LABEL, A4B_LABEL, 'the case was renamed'],
			})

			expect({
				exitCode: result.exitCode,
				line: result.output.includes(CASE_FILE_LINE),
				lotFile: existsSync(lotFile) ? readFileSync(lotFile, 'utf8') : null,
			}).toEqual({ exitCode: 1, line: true, lotFile: before })
		})

		it.each(FORMS)(
			'$form while another file is edited during its listing → written, its line holding the case file hash taken before the listing',
			async ({ call }) => {
				const lot = await acceptableLot()
				const hashBefore = fileHashOf({ root: lot.worktree, file: LOT_FILE_TEST })
				armCollectionEdit({ target: join(lot.worktree, LOT_PRODUCTION) })

				const result = await lotCommand(call(lot))

				expect({
					exitCode: result.exitCode,
					case: lastAcceptLineOf(lot)?.case,
					fileHash: lastAcceptLineOf(lot)?.fileHash,
				}).toEqual({
					exitCode: 0,
					case: LOT_DOUBLE_CASE,
					fileHash: hashBefore,
				})
			},
		)
	},
)
