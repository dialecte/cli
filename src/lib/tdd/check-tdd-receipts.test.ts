/**
 * What the gate's tdd step says of an accept entry that does not count: the case lines carry the notes of the one
 * classifier, and an unfrozen file whose case is accepted with its receipt not written names the missing step.
 */
import {
	LOT_ACCEPT_REASON,
	LOT_DOUBLE_CASE,
	LOT_FILE_TEST,
} from '../../../test/accept-standing-lot.constants.ts'
import {
	acceptedLot,
	caseHashNoteOf,
	otherVersionLot,
	receiptNotWrittenLot,
} from '../../../test/accept-standing-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { checkTddReceipts } from './check-tdd-receipts.ts'
import { ACCEPT_REASON_PREFIXES, TDD_NEXT_STEPS } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

import type { RebuiltLot } from '../../../test/carry-tdd-workspace.types.ts'

/** The tdd step's reason and lines as the gate reads them in the lot's worktree. */
async function stepOf(lot: RebuiltLot): Promise<{ reason?: string; lines: string[] }> {
	const check = await checkTddReceipts({
		root: lot.worktree,
		packageJson: readPackageJson(lot.worktree),
		measureLot: true,
	})
	return {
		reason: check.reason,
		lines: [...(check.lines ?? []), ...(check.details ?? [])],
	}
}

describe('the gate tdd step: the case lines carry the notes of the accept', () => {
	it(
		'accepted, receipt not written (case 1) → the case line holds the receiptNotWritten note',
		async () => {
			const lot = await receiptNotWrittenLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'receipt-not-written' })

			const { lines } = await stepOf(lot)

			expect(lines).toContain(`missing receipt  ${LOT_DOUBLE_CASE}  ${note}`)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)

	it(
		'an accept of another version of the case (V1) → the case line holds the otherVersionRed note',
		async () => {
			const lot = await otherVersionLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'other-version' })

			const { lines } = await stepOf(lot)

			expect(lines).toContain(`missing receipt  ${LOT_DOUBLE_CASE}  ${note}`)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})

describe('the gate tdd step: an unfrozen file whose case is accepted, receipt not written', () => {
	it(
		'the reason stays test code changed outside tdd red; the lines name the receiptNotWritten step before the tail',
		async () => {
			const lot = await receiptNotWrittenLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'receipt-not-written' })

			const { reason, lines } = await stepOf(lot)

			expect({
				reason,
				named: lines.includes(note),
				beforeTail: lines.indexOf(note) < lines.indexOf(TDD_NEXT_STEPS),
				tailLast: lines.at(-1),
			}).toEqual({
				reason: `test code changed outside tdd red: ${LOT_FILE_TEST}`,
				named: true,
				beforeTail: true,
				tailLast: TDD_NEXT_STEPS,
			})
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})

describe('the gate tdd step: guard, a counted accept', () => {
	it(
		'guard: a counted accept shows its evidence line with the case and its reason, and no note',
		async () => {
			const lot = await acceptedLot()

			const { lines } = await stepOf(lot)

			expect(lines).toContain(
				`accepted  ${LOT_DOUBLE_CASE}  ${ACCEPT_REASON_PREFIXES.base}${LOT_ACCEPT_REASON}`,
			)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})
