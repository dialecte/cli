/** `lot moved <from> <to>` over a chain: a `from` that is the `to` of a declared entry, a rename back, a loop. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotCommand } from '../../test/lot-command.ts'
import {
	A4B_CALL,
	A4B_LABEL,
	A4_CALL,
	A4_LABEL,
	MOVE_REASON,
	RETIRE_FILE,
	THIRD_CALL,
	THIRD_LABEL,
} from '../../test/retire-lot.constants.ts'
import { retireTestOf, strandedLotOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotMovedEntry } from '../lib/tdd/tdd.types.ts'

/** The stranded lot's worktree (A4 holds a red), its test file holding `calls` and its lot file declaring `moved`. */
async function worktreeOf(params: { calls: string[]; moved: LotMovedEntry[] }): Promise<string> {
	const stranded = await strandedLotOf({ accepted: false })
	const root = stranded.lot.worktree
	writeFiles({
		root,
		files: {
			[RETIRE_FILE]: retireTestOf(params.calls),
			'.dialecte/lot.json': `${JSON.stringify({ tdd: 'exempt: a rename', moved: params.moved })}\n`,
		},
	})
	return root
}

function movedOf(root: string): LotMovedEntry[] {
	return JSON.parse(readFileSync(join(root, '.dialecte', 'lot.json'), 'utf8')).moved
}

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('dialecte lot moved, over a chain', () => {
	it(
		'B never had a red but is the target of A->B → B->C is recorded',
		{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
		async () => {
			const declared = { from: A4_LABEL, to: A4B_LABEL, reason: MOVE_REASON }
			const root = await worktreeOf({ calls: [A4B_CALL, THIRD_CALL], moved: [declared] })

			const result = await lotCommand({
				cwd: root,
				argv: ['moved', A4B_LABEL, THIRD_LABEL, MOVE_REASON],
			})

			expect({ exitCode: result.exitCode, moved: movedOf(root) }).toEqual({
				exitCode: 0,
				moved: [declared, { from: A4B_LABEL, to: THIRD_LABEL, reason: MOVE_REASON }],
			})
		},
	)

	it(
		'A->B declared, A in the change, B holds a red, the move is B->A → recorded as a rename back',
		{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
		async () => {
			// A4 (the case holding the red) is the B of the pair: the declared hop is A4b -> A4, the move A4 -> A4b
			const declared = { from: A4B_LABEL, to: A4_LABEL, reason: MOVE_REASON }
			const root = await worktreeOf({ calls: [A4_CALL, A4B_CALL], moved: [declared] })

			const result = await lotCommand({
				cwd: root,
				argv: ['moved', A4_LABEL, A4B_LABEL, MOVE_REASON],
			})

			expect({ exitCode: result.exitCode, moved: movedOf(root) }).toEqual({
				exitCode: 0,
				moved: [declared, { from: A4_LABEL, to: A4B_LABEL, reason: MOVE_REASON }],
			})
		},
	)

	it(
		'A->B and B->C declared, C->A → refused naming the hop A->B to remove (a direct reverse of a declared hop is allowed, a longer cycle is refused), nothing written',
		{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
		async () => {
			const declared = [
				{ from: A4_LABEL, to: A4B_LABEL, reason: MOVE_REASON },
				{ from: A4B_LABEL, to: THIRD_LABEL, reason: MOVE_REASON },
			]
			const root = await worktreeOf({ calls: [A4_CALL, A4B_CALL, THIRD_CALL], moved: declared })

			const result = await lotCommand({
				cwd: root,
				argv: ['moved', THIRD_LABEL, A4_LABEL, MOVE_REASON],
			})

			expect({ exitCode: result.exitCode, output: result.output, moved: movedOf(root) }).toEqual({
				exitCode: 2,
				output: `lot: moved ${JSON.stringify(THIRD_LABEL)} to ${JSON.stringify(A4_LABEL)} closes a loop through the moves already declared; drop one hop first: lot moved --remove ${JSON.stringify(A4_LABEL)} ${JSON.stringify(A4B_LABEL)}`,
				moved: declared,
			})
		},
	)
})
