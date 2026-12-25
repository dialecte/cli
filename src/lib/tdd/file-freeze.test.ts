/**
 * V3 of design FRZ-1: the one reader of a test file's freeze state over whole ledgers. A freeze at the file's hash is
 * `frozen` whatever an open record says; the last entry naming the file decides the rest.
 */
import { freezeOf, ledgerOf, receiptOf } from '../../../test/tdd-receipt.ts'
import { fileFreezeOf } from './file-freeze.ts'

import { describe, expect, it } from 'vitest'

import type { FileFreeze, OpenRefusal, TddEntry, TddFreeze } from './tdd.types.ts'

const FILE = 'src/a.test.ts'
const OTHER_FILE = 'src/b.test.ts'
const HASH_NOW = 'f'.repeat(64)
const HASH_OLD = '1'.repeat(64)
const FIRST_AT = '2026-12-20T10:00:00.000Z'
const SECOND_AT = '2026-12-20T11:00:00.000Z'

const REFUSED: OpenRefusal[] = [
	{ row: `${FILE}::a > two`, reason: 'it ran green: this test proves nothing yet' },
	{ row: `${FILE}::a > three`, reason: 'it ran green: this test proves nothing yet' },
]

/** A freeze entry that leaves `file` open at `hash` with `refused`, freezing nothing. */
function openEntryOf(params: {
	file: string
	hash: string
	at: string
	refused?: OpenRefusal[]
}): TddFreeze {
	return {
		kind: 'freeze',
		files: {},
		open: { [params.file]: { hash: params.hash, refused: params.refused ?? REFUSED } },
		at: params.at,
	}
}

/** The red receipt of `a > one` at the file's bytes now. */
const RED_ONE = receiptOf({
	kind: 'red',
	file: FILE,
	name: 'a > one',
	at: FIRST_AT,
	testFileHash: HASH_NOW,
	caseHash: 'a'.repeat(64),
})

type Row = { title: string; entries: TddEntry[]; expected: FileFreeze }

describe('fileFreezeOf', () => {
	it.each<Row>([
		{
			title: 'V3.1 · a freeze names the file at its hash now -> frozen',
			entries: [RED_ONE, freezeOf({ file: FILE, hash: HASH_NOW, at: FIRST_AT })],
			expected: { kind: 'frozen' },
		},
		{
			title: 'V3.2 · the last red left the file open at its hash now -> open with its refused rows',
			entries: [openEntryOf({ file: FILE, hash: HASH_NOW, at: FIRST_AT })],
			expected: { kind: 'open', refused: REFUSED },
		},
		{
			title: 'V3.3 · a freeze names the file at older bytes -> edited, was frozen',
			entries: [freezeOf({ file: FILE, hash: HASH_OLD, at: FIRST_AT })],
			expected: { kind: 'edited', was: 'frozen' },
		},
		{
			title:
				'V3.4 · the last red left the file open at older bytes -> edited open with its recorded rows',
			entries: [openEntryOf({ file: FILE, hash: HASH_OLD, at: FIRST_AT })],
			expected: { kind: 'editedOpen', refused: REFUSED },
		},
		{
			title: 'V3.5 · no entry names the file (receipts only) -> never',
			entries: [RED_ONE],
			expected: { kind: 'never' },
		},
		{
			title: 'V3.6 · a freeze at the hash now after an open record at that hash -> frozen',
			entries: [
				openEntryOf({ file: FILE, hash: HASH_NOW, at: FIRST_AT }),
				freezeOf({ file: FILE, hash: HASH_NOW, at: SECOND_AT }),
			],
			expected: { kind: 'frozen' },
		},
		{
			title:
				'V3.7 · frozen at the hash now, then open at other bytes, the bytes reverted to the frozen ones -> frozen (a freeze at the hash wins)',
			entries: [
				freezeOf({ file: FILE, hash: HASH_NOW, at: FIRST_AT }),
				openEntryOf({ file: FILE, hash: HASH_OLD, at: SECOND_AT }),
			],
			expected: { kind: 'frozen' },
		},
		{
			title:
				'V3.8 · open at the hash now, then frozen at other bytes, the bytes reverted to the open ones -> edited, was frozen (the later entry wins)',
			entries: [
				openEntryOf({ file: FILE, hash: HASH_NOW, at: FIRST_AT }),
				freezeOf({ file: FILE, hash: HASH_OLD, at: SECOND_AT }),
			],
			expected: { kind: 'edited', was: 'frozen' },
		},
		{
			title: 'V3.9 · frozen at older bytes, then left open at the hash now -> open',
			entries: [
				freezeOf({ file: FILE, hash: HASH_OLD, at: FIRST_AT }),
				openEntryOf({ file: FILE, hash: HASH_NOW, at: SECOND_AT }),
			],
			expected: { kind: 'open', refused: REFUSED },
		},
		{
			title: 'V3.10 · only another file left open -> never for this one',
			entries: [openEntryOf({ file: OTHER_FILE, hash: HASH_NOW, at: FIRST_AT })],
			expected: { kind: 'never' },
		},
	])('$title', (row) => {
		expect(fileFreezeOf({ ledger: ledgerOf(row.entries), file: FILE, hash: HASH_NOW })).toEqual(
			row.expected,
		)
	})
})
