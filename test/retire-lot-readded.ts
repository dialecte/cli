/**
 * The lots the "put back" rows start from: A4 in its file again under its old name with its first body. Built with plain
 * `fs` (a retirement line is written by hand, never read through a module the retirement adds), so they run on the lot
 * base too.
 */
import { tddIn } from './carry-tdd-workspace.ts'
import { lotCommand } from './lot-command.ts'
import { A4_AGAIN_ACCEPT_AT, A4_AGAIN_ACCEPT_REASON } from './retire-lot-readded.constants.ts'
import { A4_AGAIN_RED_AT, A4_LABEL, RETIRE_PERSON } from './retire-lot.constants.ts'
import {
	fixProduction,
	putBackA4,
	restoreA4File,
	retireByHand,
	strandedLotOf,
} from './retire-lot.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { StrandedLot } from './retire-lot.types.ts'

/**
 * The stranded lot with A4 put back (same body, `tdd red` at `A4_AGAIN_RED_AT`: a second red), then every receipt of A4
 * retired through that time: the case is in its file again holding only retired receipts.
 */
// Built by hand: the real verb refuses a retirement while A4 is listed in its file (X1), so this state cannot be reached through it.
export async function readdedLotOf(params: { accepted: boolean }): Promise<StrandedLot> {
	const stranded = await strandedLotOf({ accepted: params.accepted })
	await putBackA4({ stranded, sameBody: true })
	retireByHand({ stranded, redAt: A4_AGAIN_RED_AT, through: A4_AGAIN_RED_AT })
	return stranded
}

/**
 * A lot whose base already sums negatives right: A4 red once in the worktree (a wrong production), retired through that
 * red, then A4 put back with its first body on a right production, so `tdd red` finds it passing (a new receipt after the
 * cut).
 */
export async function passingReaddedLotOf(): Promise<StrandedLot> {
	const stranded = await strandedLotOf({ accepted: true, base: 'fixed' })
	retireByHand({ stranded })
	fixProduction({ stranded })
	restoreA4File({ stranded, sameBody: true })
	await tddIn({ cwd: stranded.lot.worktree, argv: ['red'], now: A4_AGAIN_RED_AT })
	return stranded
}

/** The lane's `lot accept` of A4 in the lot's worktree, after `A4_AGAIN_RED_AT`. */
export function laneAcceptA4(params: { stranded: StrandedLot }): Promise<CommandResult> {
	return lotCommand({
		cwd: params.stranded.lot.worktree,
		argv: ['accept', A4_LABEL, A4_AGAIN_ACCEPT_REASON],
		now: A4_AGAIN_ACCEPT_AT,
	})
}

/** The person's `lot accept --by` of A4, run from the main checkout. */
export function personAcceptA4(params: { stranded: StrandedLot }): Promise<CommandResult> {
	const { stranded } = params
	return lotCommand({
		cwd: stranded.lot.start.repository,
		argv: [
			'accept',
			A4_LABEL,
			A4_AGAIN_ACCEPT_REASON,
			'--by',
			RETIRE_PERSON,
			'--lot',
			stranded.name,
		],
		now: A4_AGAIN_ACCEPT_AT,
	})
}
