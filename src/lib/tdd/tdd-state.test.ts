/**
 * What `tdd status` shows of an accept entry of the lot file: the one classifier (`acceptStandingOf`) decides the
 * note of each case, beside the status. Each shape is built with the real verbs (`tdd red`, `lot accept`, a test edit).
 */
import { LOT_DOUBLE_CASE, LOT_NEGATIVE_CASE } from '../../../test/accept-standing-lot.constants.ts'
import {
	acceptedLot,
	caseHashNoteOf,
	handWrittenAcceptLot,
	otherVersionLot,
	provenWithStaleEntryLot,
	receiptNotWrittenLot,
	statusLineOf,
} from '../../../test/accept-standing-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { UNVERIFIED_ACCEPT_LINE, UNVERIFIED_WHY } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

describe('tdd status: the note of an accept that does not count', () => {
	it(
		'accepted, receipt not written (case 1) → its line carries the receiptNotWritten note for its file',
		async () => {
			const lot = await receiptNotWrittenLot()

			const line = await statusLineOf({ lot, label: LOT_DOUBLE_CASE })

			expect({ status: line?.status, notes: line?.notes }).toEqual({
				status: 'missing receipt',
				notes: [caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'receipt-not-written' })],
			})
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)

	it(
		'an accept of another version of the case (V1) → its line carries the otherVersionRed note, never plain accepted',
		async () => {
			const lot = await otherVersionLot()

			const line = await statusLineOf({ lot, label: LOT_DOUBLE_CASE })

			expect({ status: line?.status, notes: line?.notes }).toEqual({
				status: 'missing receipt',
				notes: [caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'other-version' })],
			})
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})

describe('tdd status: guards, the notes that stay as they are', () => {
	it(
		'guard: an entry with no store line → the note is the unverified accept line with its why, as before',
		async () => {
			const lot = await handWrittenAcceptLot()

			const line = await statusLineOf({ lot, label: LOT_DOUBLE_CASE })

			expect(line?.notes).toEqual([
				fillMessage({
					template: UNVERIFIED_ACCEPT_LINE,
					values: { why: UNVERIFIED_WHY.noAcceptLine },
				}),
			])
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)

	it(
		'guard: a counted accept with its receipt → accepted, no note',
		async () => {
			const lot = await acceptedLot()

			const line = await statusLineOf({ lot, label: LOT_DOUBLE_CASE })

			expect({ status: line?.status, notes: line?.notes }).toEqual({
				status: 'accepted',
				notes: undefined,
			})
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)

	it(
		'guard: a case its own red then green proved, a stale entry naming it → green, no note',
		async () => {
			const lot = await provenWithStaleEntryLot()

			const line = await statusLineOf({ lot, label: LOT_NEGATIVE_CASE })

			expect({ status: line?.status, notes: line?.notes }).toEqual({
				status: 'green',
				notes: undefined,
			})
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})
