import { freezeOf, ledgerOf, receiptOf } from '../../../test/tdd-receipt.ts'
import { notFrozenNoteOf } from './route-notes.ts'

import { describe, expect, it } from 'vitest'

import type { CaseStatus, TddEntry, TddReceipt } from './tdd.types.ts'

const FILE = 'src/a.test.ts'
const FILE_NOW = 'f'.repeat(64)
const FILE_OLD = '1'.repeat(64)
const CASE_ONE_HASH = 'a'.repeat(64)
const CASE_ONE_OLD_HASH = '2'.repeat(64)
const CASE_TWO_HASH = 'b'.repeat(64)
const CASE_THREE_HASH = 'c'.repeat(64)
const RED_AT = '2026-12-20T10:00:00.000Z'
const EARLIER_AT = '2026-12-19T10:00:00.000Z'

/** The proof of `a > one`: a pass needing no red, at the file's bytes and the case's hash now unless a row says. */
function proofOf(
	parts: {
		kind?: 'unchanged' | 'accepted'
		testFileHash?: string
		caseHash?: string
		at?: string
	} = {},
): TddReceipt {
	return receiptOf({
		kind: parts.kind ?? 'unchanged',
		file: FILE,
		name: 'a > one',
		at: parts.at ?? RED_AT,
		testFileHash: parts.testFileHash ?? FILE_NOW,
		caseHash: parts.caseHash ?? CASE_ONE_HASH,
	})
}

/** A case that a red refused, at `at`: of the file `a` unless a row names another. */
function refusedOf(params: {
	name: string
	caseHash: string
	at?: string
	file?: string
}): TddReceipt {
	return receiptOf({
		kind: 'refused',
		file: params.file ?? FILE,
		name: params.name,
		at: params.at ?? RED_AT,
		testFileHash: FILE_NOW,
		caseHash: params.caseHash,
		reason: 'it ran green: this test proves nothing yet',
	})
}

/** The proofs the rows share: a row puts the same object in its ledger and in its counting receipts, as `readTddState` does. */
const PROOF = proofOf()
const PROOF_ACCEPTED = proofOf({ kind: 'accepted' })
const PROOF_OLD_FILE = proofOf({ testFileHash: FILE_OLD })
const PROOF_OLD_CASE = proofOf({ caseHash: CASE_ONE_OLD_HASH })
const EARLIER_PROOF = proofOf({ testFileHash: FILE_OLD, at: EARLIER_AT })
const REFUSED_TWO = refusedOf({ name: 'a > two', caseHash: CASE_TWO_HASH })
const REFUSED_THREE = refusedOf({ name: 'a > three', caseHash: CASE_THREE_HASH })
const REFUSED_TWO_EARLIER = refusedOf({ name: 'a > two', caseHash: CASE_TWO_HASH, at: EARLIER_AT })
const REFUSED_OTHER_FILE = refusedOf({
	file: 'src/b.test.ts',
	name: 'b > one',
	caseHash: CASE_TWO_HASH,
})

type Row = {
	title: string
	entries: TddEntry[]
	counting: TddReceipt[]
	status?: CaseStatus
	caseHash?: string
	expected: string | undefined
}

describe('notFrozenNoteOf', () => {
	it.each<Row>([
		{
			title:
				"A1 · a case unchanged at its file's bytes, its red refused a sibling, the file never frozen -> the note names the sibling and tdd red",
			entries: [PROOF, REFUSED_TWO],
			counting: [PROOF],
			expected:
				'its file is not frozen at these bytes: the red that judged it refused src/a.test.ts::a > two; settle each (prove it red, accept it, or fix why it is refused), then dialecte tdd red',
		},
		{
			title:
				"A2 · a case accepted at its file's new bytes, the file frozen at older bytes, its red refused a sibling -> the note names the sibling",
			entries: [
				freezeOf({ file: FILE, hash: FILE_OLD, at: EARLIER_AT }),
				EARLIER_PROOF,
				PROOF_ACCEPTED,
				REFUSED_TWO,
			],
			counting: [EARLIER_PROOF, PROOF_ACCEPTED],
			expected:
				'its file is not frozen at these bytes: the red that judged it refused src/a.test.ts::a > two; settle each (prove it red, accept it, or fix why it is refused), then dialecte tdd red',
		},
		{
			title: 'A3 · two siblings refused by that red -> both named, in ledger order',
			entries: [PROOF, REFUSED_TWO, REFUSED_THREE],
			counting: [PROOF],
			expected:
				'its file is not frozen at these bytes: the red that judged it refused src/a.test.ts::a > two, src/a.test.ts::a > three; settle each (prove it red, accept it, or fix why it is refused), then dialecte tdd red',
		},
		{
			title:
				'A3b · a case of another file refused by the same red -> not named, only the sibling of its file',
			entries: [PROOF, REFUSED_OTHER_FILE, REFUSED_TWO],
			counting: [PROOF],
			expected:
				'its file is not frozen at these bytes: the red that judged it refused src/a.test.ts::a > two; settle each (prove it red, accept it, or fix why it is refused), then dialecte tdd red',
		},
		{
			title: 'A4 · a sibling refused only by another red -> the note says a case of it',
			entries: [REFUSED_TWO_EARLIER, PROOF],
			counting: [PROOF],
			expected:
				'its file is not frozen at these bytes: the red that judged it refused a case of it; settle each (prove it red, accept it, or fix why it is refused), then dialecte tdd red',
		},
		{
			title: "A5 · the file edited since the case's proof -> no note",
			entries: [PROOF_OLD_FILE, REFUSED_TWO],
			counting: [PROOF_OLD_FILE],
			expected: undefined,
		},
		{
			title: "A6 · the case's own call edited since its proof -> no note",
			entries: [PROOF_OLD_CASE, REFUSED_TWO],
			counting: [PROOF_OLD_CASE],
			expected: undefined,
		},
		{
			title: 'A7 · a status other than test edited after red -> no note',
			entries: [PROOF, REFUSED_TWO],
			counting: [PROOF],
			status: 'unchanged',
			expected: undefined,
		},
	])('$title', (row) => {
		const note = notFrozenNoteOf({
			ledger: ledgerOf(row.entries),
			testCase: { file: FILE, name: 'a > one', project: '' },
			testFileHash: FILE_NOW,
			caseHash: row.caseHash ?? CASE_ONE_HASH,
			status: row.status ?? 'test edited after red',
			counting: row.counting,
		})

		expect(note).toBe(row.expected)
	})
})
