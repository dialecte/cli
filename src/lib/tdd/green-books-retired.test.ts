import { SCRATCH_BASE, SCRATCH_ROOT } from '../../../test/green-books-scratch.constants.ts'
/**
 * The green books and a retirement: a red-receipted case that left its file owes `tdd green` a verdict (`left-file`)
 * unless a person retired its red; a red earned after the cut counts again.
 */
import { caseLabel } from './case-id.ts'
import { unaccountedRedsOf } from './green-books.ts'

import { describe, expect, it } from 'vitest'

import type { GreenBalanceReason, GreenBooksFile } from './green-books.types.ts'
import type { RetiredRed } from './retired-reds.types.ts'
import type { RunCase, TddReceipt } from './tdd.types.ts'

const FILE = 'f.test.ts'
const HASH = 'h1'
const GONE = 'gone'
const KEPT = 'kept'
const T1 = '2026-12-01T00:00:00.000Z'
const T2 = '2026-12-02T00:00:00.000Z'
const T3 = '2026-12-03T00:00:00.000Z'

const RUN_FILE: GreenBooksFile = { file: FILE, testFileHash: HASH, movedFile: false }

/** A red receipt of case `name` of FILE at `at`. */
function red(params: { name: string; at: string }): TddReceipt {
	return {
		kind: 'red',
		file: FILE,
		name: params.name,
		project: 'a',
		testFileHash: HASH,
		caseHash: 'c1',
		productionHash: 'p',
		at: params.at,
	}
}

/** The one case the run reported: the case that stayed. */
const KEPT_RUN: RunCase = {
	file: FILE,
	name: KEPT,
	project: 'a',
	state: 'passed',
	caseHash: 'c1',
	body: '',
	ofChange: true,
	ofBase: false,
}

const GONE_LABEL = caseLabel({ file: FILE, name: GONE, project: 'a' })

/** A retirement of the case `GONE` that cuts at `through`. */
function retirement(through: string): RetiredRed {
	return {
		case: GONE_LABEL,
		redAt: T1,
		through,
		reason: 'the first test form was wrong',
		by: 'a-person',
		at: T2,
	}
}

type Row = {
	row: string
	entries: TddReceipt[]
	retired: RetiredRed[]
	expected: Array<[string, GreenBalanceReason]>
}

describe('unaccountedRedsOf with the lot store retirements', () => {
	it.each<Row>([
		{
			row: 'B1: the red of a case that left its file, retired → no unaccounted red',
			entries: [red({ name: GONE, at: T1 })],
			retired: [retirement(T1)],
			expected: [],
		},
		{
			row: 'B3: retired, then a new red after the cut, the case gone again → one left-file',
			entries: [red({ name: GONE, at: T1 }), red({ name: GONE, at: T3 })],
			retired: [retirement(T1)],
			expected: [[GONE_LABEL, 'left-file']],
		},
	])('$row', ({ entries, retired, expected }) => {
		const unaccounted = unaccountedRedsOf({
			ledger: { version: 3, entries },
			root: SCRATCH_ROOT,
			base: SCRATCH_BASE,
			files: [RUN_FILE],
			targets: { cases: [], files: [], named: [] },
			cases: [KEPT_RUN],
			accounted: new Set([caseLabel({ file: FILE, name: KEPT, project: 'a' })]),
			moves: [],
			acceptances: [],
			revisions: [],
			retired,
			projectsRunning: () => undefined,
		})

		expect(unaccounted.map(({ testCase, reason }) => [caseLabel(testCase), reason])).toEqual(
			expected,
		)
	})
})
