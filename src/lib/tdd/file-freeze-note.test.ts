/**
 * A1-A7 of design FRZ-1 (moved from the deleted `route-notes-not-frozen.test.ts`): the note a row carries when its file
 * is open, read from the recorded open rows, never from receipts. A row of an open file reads open whatever its own
 * receipts say; a file frozen at its bytes, edited after a freeze or never recorded gives no note.
 */
import { freezeOf, ledgerOf, receiptOf } from '../../../test/tdd-receipt.ts'
import { fileFreezeOf, openNoteOf } from './file-freeze.ts'

import { describe, expect, it } from 'vitest'

import type { OpenRefusal, TddEntry, TddFreeze } from './tdd.types.ts'

const FILE = 'src/a.test.ts'
const OTHER_FILE = 'src/b.test.ts'
const FILE_NOW = 'f'.repeat(64)
const FILE_OLD = '1'.repeat(64)
const RED_AT = '2026-12-20T10:00:00.000Z'
const EARLIER_AT = '2026-12-19T10:00:00.000Z'
const LATER_AT = '2026-12-21T10:00:00.000Z'
const RAN_GREEN = 'it ran green: this test proves nothing yet'

/** The pinned notes: a row with no refusal of its own, a refused row, and each when the file was edited since. */
const OPEN_ONE_OTHER =
	'its file is open: red refused 1 row(s) of it, not this one; no row of it counts until a red freezes it'
const OPEN_TWO_OTHERS =
	'its file is open: red refused 2 row(s) of it, not this one; no row of it counts until a red freezes it'
const OPEN_SELF =
	'its file is open: red refused this row; no row of it counts until a red freezes it'
const EDITED_ONE_OTHER =
	'its file is open and edited since the red that left it open: red refused 1 row(s) of it, not this one; no row of it counts until a red freezes it'

const TWO: OpenRefusal = { row: `${FILE}::a > two`, reason: RAN_GREEN }
const THREE: OpenRefusal = { row: `${FILE}::a > three`, reason: RAN_GREEN }
const ONE: OpenRefusal = { row: `${FILE}::a > one`, reason: RAN_GREEN }

/** A freeze entry leaving files open, freezing none. */
function openEntryOf(params: {
	open: Record<string, { hash: string; refused: OpenRefusal[] }>
	at?: string
}): TddFreeze {
	return { kind: 'freeze', files: {}, open: params.open, at: params.at ?? RED_AT }
}

/** The unchanged receipt of `a > one` at the file's bytes now: a proof of its own, which the note does not read. */
const PROOF = receiptOf({
	kind: 'unchanged',
	file: FILE,
	name: 'a > one',
	at: RED_AT,
	testFileHash: FILE_NOW,
	caseHash: 'a'.repeat(64),
})

type Row = { title: string; entries: TddEntry[]; expected: string | undefined }

describe('openNoteOf', () => {
	it.each<Row>([
		{
			title:
				'A1 · a row with a proof of its own, its file left open at these bytes refusing a sibling -> the open note, one row refused, not this one',
			entries: [PROOF, openEntryOf({ open: { [FILE]: { hash: FILE_NOW, refused: [TWO] } } })],
			expected: OPEN_ONE_OTHER,
		},
		{
			title:
				'A2 · the file frozen at older bytes, then left open at these bytes -> the open note (the later record wins)',
			entries: [
				freezeOf({ file: FILE, hash: FILE_OLD, at: EARLIER_AT }),
				PROOF,
				openEntryOf({ open: { [FILE]: { hash: FILE_NOW, refused: [TWO] } } }),
			],
			expected: OPEN_ONE_OTHER,
		},
		{
			title: 'A3 · two siblings recorded refused -> the note counts both',
			entries: [openEntryOf({ open: { [FILE]: { hash: FILE_NOW, refused: [TWO, THREE] } } })],
			expected: OPEN_TWO_OTHERS,
		},
		{
			title:
				'A3b · another file left open by the same red -> its rows are not counted, only those of the row file',
			entries: [
				openEntryOf({
					open: {
						[OTHER_FILE]: {
							hash: FILE_NOW,
							refused: [{ row: `${OTHER_FILE}::b > one`, reason: RAN_GREEN }],
						},
						[FILE]: { hash: FILE_NOW, refused: [TWO] },
					},
				}),
			],
			expected: OPEN_ONE_OTHER,
		},
		{
			title: 'A3c · two recorded refusals of one label -> counted once',
			entries: [
				openEntryOf({
					open: { [FILE]: { hash: FILE_NOW, refused: [TWO, { ...TWO, reason: 'another' }] } },
				}),
			],
			expected: OPEN_ONE_OTHER,
		},
		{
			title: 'A4 · the row itself is one the red refused -> the refused-row note',
			entries: [openEntryOf({ open: { [FILE]: { hash: FILE_NOW, refused: [ONE, TWO] } } })],
			expected: OPEN_SELF,
		},
		{
			title:
				'A5 · the file edited since the red that left it open -> the edited-since note with the recorded rows',
			entries: [openEntryOf({ open: { [FILE]: { hash: FILE_OLD, refused: [TWO] } } })],
			expected: EDITED_ONE_OTHER,
		},
		{
			title: 'A6 · a later red froze the file at these bytes -> no note',
			entries: [
				openEntryOf({ open: { [FILE]: { hash: FILE_NOW, refused: [TWO] } } }),
				freezeOf({ file: FILE, hash: FILE_NOW, at: LATER_AT }),
			],
			expected: undefined,
		},
		{
			title: 'A7 · no red recorded the file (receipts only) -> no note',
			entries: [PROOF],
			expected: undefined,
		},
		{
			title: 'A7b · the file edited after a freeze -> no note (the edit is not an open file)',
			entries: [PROOF, freezeOf({ file: FILE, hash: FILE_OLD, at: RED_AT })],
			expected: undefined,
		},
	])('$title', (row) => {
		expect(
			openNoteOf({
				freeze: fileFreezeOf({ ledger: ledgerOf(row.entries), file: FILE, hash: FILE_NOW }),
				testCase: { file: FILE, name: 'a > one', project: '' },
			}),
		).toBe(row.expected)
	})
})
