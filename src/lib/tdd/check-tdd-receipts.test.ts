/**
 * What the gate's tdd step says of an accept entry that does not count: the case lines carry the notes of the one
 * classifier (then the open note of a file red left open), and an open file whose case is accepted with its receipt
 * not written prints its open block and names the missing step.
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
import {
	commitAll,
	declarationNoteOf,
	repairedVitestLot,
	unreadTextOf,
	unresolvedBaseLot,
} from '../../../test/package-declaration-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackageJson } from '../package-json.ts'
import { checkTddReceipts } from './check-tdd-receipts.ts'
import {
	FILE_OPEN_HEADER,
	FILE_OPEN_REASON,
	FILE_OPEN_ROUTE,
	FILE_OPEN_ROW,
	FILE_OPEN_THEN,
	OPEN_NOTE_SELF,
	OPEN_NOTE_STATES,
} from './file-freeze.constants.ts'
import { readLedger } from './tdd-files.ts'
import { ACCEPT_REASON_PREFIXES, TDD_NEXT_STEPS, UNNAMED_LOT } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

import type { RebuiltLot } from '../../../test/carry-tdd-workspace.types.ts'
import type { TddReceipt } from './tdd.types.ts'

/** The open note of a row its file's red refused, in the file's `state` (design FRZ-1 D5). */
function selfNoteOf(state: string): string {
	return fillMessage({ template: OPEN_NOTE_SELF, values: { state } })
}

/** The gate's block of the lot's open test file, from the refused receipts its red wrote; the gate names no lot. */
function openBlockOf(lot: RebuiltLot): string[] {
	const ledger = readLedger(lot.worktree)
	const rows =
		'failure' in ledger
			? []
			: ledger.entries.filter(
					(entry): entry is TddReceipt => entry.kind === 'refused' && entry.file === LOT_FILE_TEST,
				)
	const route = fillMessage({ template: FILE_OPEN_ROUTE, values: { lot: UNNAMED_LOT } })
	return [
		fillMessage({
			template: FILE_OPEN_HEADER,
			values: { file: LOT_FILE_TEST, count: String(rows.length) },
		}),
		...rows.map((entry) =>
			fillMessage({
				template: FILE_OPEN_ROW,
				values: { row: `${entry.file}::${entry.name}`, reason: entry.reason ?? '', route },
			}),
		),
		FILE_OPEN_THEN,
	]
}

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
		'accepted, receipt not written (case 1) → the case line holds the receiptNotWritten note, then the open note',
		async () => {
			const lot = await receiptNotWrittenLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'receipt-not-written' })

			const { lines } = await stepOf(lot)

			expect(lines).toContain(
				`missing receipt  ${LOT_DOUBLE_CASE}  ${note}  ${selfNoteOf(OPEN_NOTE_STATES.open)}`,
			)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)

	it(
		'an accept of another version of the case (V1) → the case line holds the otherVersionRed note, then the edited-since open note',
		async () => {
			const lot = await otherVersionLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'other-version' })

			const { lines } = await stepOf(lot)

			expect(lines).toContain(
				`missing receipt  ${LOT_DOUBLE_CASE}  ${note}  ${selfNoteOf(OPEN_NOTE_STATES.edited)}`,
			)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})

describe('the gate tdd step: an open file whose case is accepted, receipt not written', () => {
	it(
		'the reason names the open file, never test code changed outside tdd red; the lines hold the open block, then the receiptNotWritten step, before the tail',
		async () => {
			const lot = await receiptNotWrittenLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'receipt-not-written' })
			const block = openBlockOf(lot)

			const { reason, lines } = await stepOf(lot)

			const start = lines.indexOf(block[0])
			expect({
				reason,
				block: lines.slice(start, start + block.length),
				blockBeforeNote: start >= 0 && start < lines.indexOf(note),
				named: lines.includes(note),
				beforeTail: lines.indexOf(note) < lines.indexOf(TDD_NEXT_STEPS),
				tailLast: lines.at(-1),
			}).toEqual({
				reason: `2 of 2 case(s) of the change without a red receipt then a green one; ${fillMessage({ template: FILE_OPEN_REASON, values: { count: '1', files: LOT_FILE_TEST } })}`,
				block,
				blockBeforeNote: true,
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

describe('the gate tdd step over an unread declaration', () => {
	it('gate --fast, the lot base not resolvable → failed with the refusal', async () => {
		const { root } = unresolvedBaseLot({})

		const check = await checkTddReceipts({ root, packageJson: readPackageJson(root) })

		expect(check).toEqual({ status: 'failed', reason: unreadTextOf(root) })
	})

	it('a base package.json that does not parse, repaired → passes, saying whose declaration counts', async () => {
		const root = repairedVitestLot()
		commitAll(root)

		const check = await checkTddReceipts({
			root,
			packageJson: readPackageJson(root),
			measureLot: true,
		})

		const said = [check.note, check.baseNote, ...(check.lines ?? []), ...(check.details ?? [])]
		expect(check.status).toBe('passed')
		expect(said.join('\n')).toContain(declarationNoteOf(root))
	})
})
