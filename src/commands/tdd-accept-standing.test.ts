/**
 * What `tdd red` and `tdd green` show of an accept entry that does not count: the same notes as `tdd status`, from the
 * one classifier; a `tdd red` on a case accepted with its receipt not written writes the receipt (the route works).
 */
import { LOT_NEGATIVE_CASE, LOT_DOUBLE_CASE } from '../../test/accept-standing-lot.constants.ts'
import {
	caseHashNoteOf,
	kindsOf,
	lineOf,
	otherVersionFailingOnBaseLot,
	otherVersionLot,
	receiptNotWrittenLot,
} from '../../test/accept-standing-lot.ts'
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

describe('tdd red and tdd green: the note of an accept that does not count', () => {
	it(
		'tdd red on an accept of another version that fails on the base → the line holds the otherVersionRed note, no accepted receipt',
		async () => {
			const lot = await otherVersionFailingOnBaseLot()
			const note = caseHashNoteOf({ lot, label: LOT_NEGATIVE_CASE, standing: 'other-version' })

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect({
				line: lineOf(red.output, LOT_NEGATIVE_CASE),
				receipts: kindsOf(lot.worktree, LOT_NEGATIVE_CASE),
			}).toEqual({
				line: expect.stringContaining(note),
				receipts: expect.not.arrayContaining(['accepted']),
			})
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)

	it(
		'guard: tdd red on a case accepted with its receipt not written → the accepted receipt is written, no note',
		async () => {
			const lot = await receiptNotWrittenLot()

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect({
				line: lineOf(red.output, LOT_DOUBLE_CASE),
				receipts: kindsOf(lot.worktree, LOT_DOUBLE_CASE),
			}).toEqual({
				line: expect.stringMatching(/^accepted /),
				receipts: expect.arrayContaining(['accepted']),
			})
			expect(lineOf(red.output, LOT_DOUBLE_CASE)).not.toContain(
				caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'receipt-not-written' }),
			)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)

	it(
		'tdd green on an accept of another version of the case (V1) → the line holds the same otherVersionRed note',
		async () => {
			const lot = await otherVersionLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'other-version' })

			const green = await tddIn({ cwd: lot.worktree, argv: ['green'] })

			expect(lineOf(green.output, LOT_DOUBLE_CASE)).toContain(note)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})
