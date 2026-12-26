/** `lot moved <from> <to>` of an accepted case: recorded once the case has left the change, refused while it is kept. */
import { readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { lotCommand } from '../../test/lot-command.ts'
import {
	A4B_CALL,
	A4B_LABEL,
	A4_LABEL,
	MOVE_REASON,
	RETIRE_FILE,
	SUM_CALL,
	THIRD_CALL,
	THIRD_LABEL,
} from '../../test/retire-lot.constants.ts'
import { retireTestOf, strandedLotOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotMovedEntry } from '../lib/tdd/tdd.types.ts'

/** The `moved` entries of the worktree's lot file. */
function movedOf(root: string): LotMovedEntry[] | undefined {
	return JSON.parse(readFileSync(join(root, '.dialecte', 'lot.json'), 'utf8')).moved
}

type MoveRow = {
	/** The calls the test file holds when the move is declared. */
	calls: string[]
	exitCode: number
	/** The answer, given the worktree's real path. */
	outputOf: (root: string) => string
	moved: LotMovedEntry[] | undefined
}

const MOVE_ROWS: Record<string, MoveRow> = {
	'A accepted with no red, gone from the change → the move is recorded': {
		calls: [SUM_CALL, THIRD_CALL],
		exitCode: 0,
		outputOf: (root) => `lot: ${join(root, '.dialecte', 'lot.json')} written`,
		moved: [{ from: A4B_LABEL, to: THIRD_LABEL, reason: MOVE_REASON }],
	},
	'A accepted with no red, kept in the change as a copy → refused, nothing written': {
		calls: [SUM_CALL, A4B_CALL, THIRD_CALL],
		exitCode: 2,
		// as an unknown case id: a kept case is no source, the one red case of the file is the nearest
		outputOf: () => `no such case id: '${A4B_LABEL}'; the nearest: '${A4_LABEL}'`,
		moved: undefined,
	},
}

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('dialecte lot moved, of an accepted case', () => {
	for (const [name, row] of Object.entries(MOVE_ROWS))
		it(name, { timeout: LOT_TDD_SCENARIO_TIMEOUT }, async () => {
			const stranded = await strandedLotOf({ accepted: true })
			const root = realpathSync(stranded.lot.worktree)
			writeFiles({ root, files: { [RETIRE_FILE]: retireTestOf(row.calls) } })

			const result = await lotCommand({
				cwd: root,
				argv: ['moved', A4B_LABEL, THIRD_LABEL, MOVE_REASON],
			})

			expect({ exitCode: result.exitCode, output: result.output, moved: movedOf(root) }).toEqual({
				exitCode: row.exitCode,
				output: row.outputOf(root),
				moved: row.moved,
			})
		})
})
