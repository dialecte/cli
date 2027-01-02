/**
 * The lot `lot voided` acts on: A4 red on the buggy production through the real `tdd red`, its case still in its file.
 * With `revised`, A4 is then revised in place inside a running test-writer station (`lot revised`) to a body that passes
 * on the lot base, and `tdd red` refuses it. With `base: 'fixed'` the lot base is right, A4 was red against the lot's own
 * broken production, and the production is put right before the revision. The verb is called only through `runLotCommand`.
 */
import { basename } from 'node:path'

import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import { lotCommand } from './lot-command.ts'
import {
	A4_CALL,
	A4_LABEL,
	A4_RED_AT,
	RETIRE_AT,
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_FIXED,
	RETIRE_PRODUCTION,
	SUM_CALL,
} from './retire-lot.constants.ts'
import { retireTestOf, retireWordsOf } from './retire-lot.ts'
import { writeFiles } from './scratch-repository.ts'
import {
	A4_REVISED_PASSING_CALL,
	VOIDED_REFUSED_AT,
	VOIDED_REVISED_AT,
	VOIDED_REVISION_REASON,
	VOIDED_STATION_AT,
} from './voided-lot.constants.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { StrandedLot } from './retire-lot.types.ts'

/**
 * A4 holds a red and is still listed. `committedCall` puts a form of A4 in the lot base too, so the file can be put back
 * to the base bytes; `revised` runs the revision and the refused `tdd red` after the red.
 */
export async function voidedLotOf(
	params: { revised?: boolean; committedCall?: string; base?: 'buggy' | 'fixed' } = {},
): Promise<StrandedLot> {
	const committedCalls = params.committedCall === undefined ? [] : [params.committedCall]
	const lot = await rebuiltLot({
		committed: {
			[RETIRE_PRODUCTION]: params.base === 'fixed' ? RETIRE_FIXED : RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL, ...committedCalls]),
		},
		source: { canned: true },
		rebuilt: {
			[RETIRE_PRODUCTION]: RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]),
		},
		from: false,
	})
	const name = basename(lot.lotFolder)
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4_RED_AT })
	if (params.revised !== true) return { lot, name }
	if (params.base === 'fixed')
		writeFiles({ root: lot.worktree, files: { [RETIRE_PRODUCTION]: RETIRE_FIXED } })
	await verbOf({
		cwd: lot.worktree,
		argv: ['station', name, 'start', 'test-writer', '--step', '1'],
		now: VOIDED_STATION_AT,
	})
	writeFiles({
		root: lot.worktree,
		files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_REVISED_PASSING_CALL]) },
	})
	await verbOf({
		cwd: lot.worktree,
		argv: ['revised', A4_LABEL, VOIDED_REVISION_REASON],
		now: VOIDED_REVISED_AT,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: VOIDED_REFUSED_AT })
	return { lot, name }
}

/** A lot verb of the given that must succeed: it throws with its output otherwise. */
async function verbOf(params: { cwd: string; argv: string[]; now: Date }): Promise<void> {
	const result = await lotCommand(params)
	if (result.exitCode !== 0)
		throw new Error(`lot ${params.argv.join(' ')} failed (${result.exitCode}): ${result.output}`)
}

/** `lot <retireVerb> <words>` from `cwd`; `gone` and `voided` take the same words. */
export function retireAs(params: {
	retireVerb: 'gone' | 'voided'
	cwd: string
	words: string[]
	now?: Date
}): Promise<CommandResult> {
	return lotCommand({
		cwd: params.cwd,
		argv: [params.retireVerb, ...params.words],
		now: params.now ?? RETIRE_AT,
	})
}

/** A person's void of A4, signed from the main checkout. */
export function voidA4(params: { stranded: StrandedLot }): Promise<CommandResult> {
	const { stranded } = params
	return retireAs({
		retireVerb: 'voided',
		cwd: stranded.lot.start.repository,
		words: retireWordsOf({ stranded }),
	})
}
