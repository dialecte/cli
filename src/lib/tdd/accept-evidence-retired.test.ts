/**
 * The last red of a case and a retirement: a red at or before the cut is no red (it never blocks an accept of the
 * same name put back); a red after the cut is the last red.
 */
import { lastRedReceiptOf } from './accept-evidence.ts'

import { describe, expect, it } from 'vitest'

import type { RetiredRed } from './retired-reds.types.ts'
import type { TddReceipt } from './tdd.types.ts'

const FILE = 'src/add.test.ts'
const NAME = 'A'
const T1 = '2026-12-01T00:00:00.000Z'
const T2 = '2026-12-02T00:00:00.000Z'
const T3 = '2026-12-03T00:00:00.000Z'

/** A red receipt of the case at `at`. */
function red(at: string): TddReceipt {
	return {
		kind: 'red',
		file: FILE,
		name: NAME,
		project: '',
		testFileHash: 'h1',
		caseHash: 'a1',
		productionHash: 'p',
		at,
	}
}

const RETIREMENT: RetiredRed = {
	case: `${FILE}::${NAME}`,
	redAt: T1,
	through: T1,
	reason: 'the first test form was wrong',
	by: 'a-person',
	at: T2,
}

/** The time of the last red `lastRedReceiptOf` finds in `entries`, the case's red at T1 retired. */
function lastRedAtOf(entries: TddReceipt[]): string | undefined {
	return lastRedReceiptOf({
		ledger: { version: 3, entries },
		testCase: { file: FILE, name: NAME, project: '' },
		retired: [RETIREMENT],
	})?.at
}

type Row = {
	row: string
	/** The last red when T1 is the only red, and when a red at T3 follows the cut. */
	expected: { retiredOnly: string | undefined; afterCut: string | undefined }
}

describe('lastRedReceiptOf with the lot store retirements', () => {
	it.each<Row>([
		{
			row: 'A1: a retired red → undefined; with a red after the cut → that red',
			expected: { retiredOnly: undefined, afterCut: T3 },
		},
	])('$row', ({ expected }) => {
		expect({
			retiredOnly: lastRedAtOf([red(T1)]),
			afterCut: lastRedAtOf([red(T1), red(T3)]),
		}).toEqual(expected)
	})
})
