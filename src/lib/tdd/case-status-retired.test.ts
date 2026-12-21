/**
 * The status of a case and a retirement: a case put back under a retired name, with the body of the retired red,
 * holds only skipped receipts, so no proof counts and it is `missing receipt`.
 */
import { caseStatusOf } from './case-status.ts'

import { describe, expect, it } from 'vitest'

import type { RetiredRed } from './retired-reds.types.ts'
import type { CaseStatus, TddEntry } from './tdd.types.ts'

const FILE = 'src/add.test.ts'
const NAME = 'A'
const HASH = 'h1'
const TEXT = 'a1'
const T1 = '2026-12-01T00:00:00.000Z'
const T2 = '2026-12-02T00:00:00.000Z'
const ROOT = '/package'

const RED: TddEntry = {
	kind: 'red',
	file: FILE,
	name: NAME,
	project: '',
	testFileHash: HASH,
	caseHash: TEXT,
	productionHash: 'p',
	at: T1,
}
const FREEZE: TddEntry = { kind: 'freeze', files: { [FILE]: HASH }, at: T1 }

const RETIREMENT: RetiredRed = {
	case: `${FILE}::${NAME}`,
	redAt: T1,
	through: T1,
	reason: 'the first test form was wrong',
	by: 'a-person',
	at: T2,
}

type Row = { row: string; retired: RetiredRed[]; status: CaseStatus }

describe('caseStatusOf with the lot store retirements', () => {
	it.each<Row>([
		{
			row: 'S1: the case put back with the retired red as its only receipt → missing receipt',
			retired: [RETIREMENT],
			status: 'missing receipt',
		},
	])('$row', ({ retired, status }) => {
		expect(
			caseStatusOf({
				root: ROOT,
				ledger: { version: 3, entries: [RED, FREEZE] },
				testCase: { file: FILE, name: NAME, project: '' },
				testFileHash: HASH,
				caseHash: TEXT,
				acceptances: [],
				revisions: [],
				retired,
			}),
		).toBe(status)
	})
})
