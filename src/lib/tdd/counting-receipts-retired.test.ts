/**
 * The read rule and a retirement: every receipt of the retired case written up to the cut (its `through`) is skipped
 * with the reason `retired`, whatever its kind; a receipt after the cut counts; a retirement of another case changes
 * nothing.
 */
import { countingReceipts } from './counting-receipts.ts'
import { RETIRED_SKIP_REASON } from './retired-reds.constants.ts'

import { describe, expect, it } from 'vitest'

import type { RetiredRed } from './retired-reds.types.ts'
import type { LotCaseEntry, ReceiptKind, TddReceipt } from './tdd.types.ts'

const FILE = 'src/add.test.ts'
const LABEL = `${FILE}::A`
const T1 = '2026-12-01T00:00:00.000Z'
const T2 = '2026-12-02T00:00:00.000Z'
const T3 = '2026-12-03T00:00:00.000Z'
const T4 = '2026-12-04T00:00:00.000Z'

/** A receipt of case `name` of FILE at `at`. */
function receipt(params: { kind: ReceiptKind; at: string; name?: string }): TddReceipt {
	return {
		kind: params.kind,
		file: FILE,
		name: params.name ?? 'A',
		project: '',
		testFileHash: 'h1',
		caseHash: 'a1',
		productionHash: 'p',
		at: params.at,
	}
}

/** A retirement of `label` that cuts at `through`. */
function retirement(params: { label: string; through: string }): RetiredRed {
	return {
		case: params.label,
		redAt: T1,
		through: params.through,
		reason: 'the first test form was wrong',
		by: 'a-person',
		at: T3,
	}
}

const ACCEPT_ENTRY: LotCaseEntry = { case: LABEL, reason: 'pins behaviour that already exists' }

type Row = {
	row: string
	entries: TddReceipt[]
	acceptances: LotCaseEntry[]
	retired: RetiredRed[]
	/** The kind and time of each receipt that counts, oldest first. */
	counting: Array<[ReceiptKind, string]>
	/** The kind, time and reason of each skipped receipt, oldest first. */
	skipped: Array<[ReceiptKind, string, string]>
}

describe('countingReceipts with the lot store retirements', () => {
	it.each<Row>([
		{
			row: 'C1: red, green, accepted at T1-T3, retired through T3, a red at T4 → the three skipped as retired, the T4 red counts',
			entries: [
				receipt({ kind: 'red', at: T1 }),
				receipt({ kind: 'green', at: T2 }),
				receipt({ kind: 'accepted', at: T3 }),
				receipt({ kind: 'red', at: T4 }),
			],
			acceptances: [ACCEPT_ENTRY],
			retired: [retirement({ label: LABEL, through: T3 })],
			counting: [['red', T4]],
			skipped: [
				['red', T1, RETIRED_SKIP_REASON],
				['green', T2, RETIRED_SKIP_REASON],
				['accepted', T3, RETIRED_SKIP_REASON],
			],
		},
		{
			row: 'C2: a retirement of another case → every receipt of the case counts',
			entries: [
				receipt({ kind: 'red', at: T1 }),
				receipt({ kind: 'green', at: T2 }),
				receipt({ kind: 'red', at: T3 }),
			],
			acceptances: [],
			retired: [retirement({ label: `${FILE}::B`, through: T3 })],
			counting: [
				['red', T1],
				['green', T2],
				['red', T3],
			],
			skipped: [],
		},
	])('$row', ({ entries, acceptances, retired, counting, skipped }) => {
		const result = countingReceipts({
			ledger: { version: 3, entries },
			testCase: { file: FILE, name: 'A', project: '' },
			acceptances,
			revisions: [],
			retired,
		})

		expect({
			counting: result.counting.map((counted) => [counted.kind, counted.at]),
			skipped: result.skipped.map((one) => [one.receipt.kind, one.receipt.at, one.reason]),
		}).toEqual({ counting, skipped })
	})
})
