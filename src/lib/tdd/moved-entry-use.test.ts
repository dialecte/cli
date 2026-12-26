import {
	BODY_C,
	CARRIED_ENTRY,
	CARRY_REASON,
	CASE_C,
	LABEL_A,
	LABEL_C,
	MOVE_A_TO_B,
	MOVE_A_TO_C,
	MOVE_B_TO_C,
} from '../../../test/accept-chain.constants.ts'
import { movedEntryUseOf } from './moved-entry-use.ts'
import { caseHashOfBody } from './select-cases.ts'
import { UNVERIFIED_WHY } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

import type { MovedEntryUse, MovedUseCase } from './moved-entry-use.types.ts'
import type {
	DeclaredCaseEntry,
	LotCaseEntry,
	LotMovedEntry,
	ReceiptFlag,
	TddLedger,
} from './tdd.types.ts'

const FROM_FILE = 'a.test.ts'
const TO_FILE = 'b.test.ts'
const SOURCE = { file: FROM_FILE, name: 'a > one', project: '' }
const TARGET = { file: TO_FILE, name: 'a > two', project: '' }
const ENTRY: LotMovedEntry = {
	from: `${FROM_FILE}::${SOURCE.name}`,
	to: `${TO_FILE}::${TARGET.name}`,
	reason: 'renamed',
}

type Red = { of: typeof SOURCE; caseHash: string; flags?: ReceiptFlag[] }

/** A ledger of counting red receipts, in order. */
function ledgerOf(reds: Red[]): TddLedger {
	return {
		version: 3,
		entries: reds.map((red) => ({
			kind: 'red',
			...red.of,
			testFileHash: 'f',
			caseHash: red.caseHash,
			productionHash: 'p',
			at: '2026-12-20T00:00:00.000Z',
			...(red.flags && { flags: red.flags }),
		})),
	}
}

/** The use of `ENTRY` over a ledger, the target's cases listed with the hash they have now. */
function useOf(params: {
	reds: Red[]
	cases: MovedUseCase[]
	files?: { file: string; movedFile?: boolean }[]
}): MovedEntryUse {
	return movedEntryUseOf({
		entry: ENTRY,
		ledger: ledgerOf(params.reds),
		cases: params.cases,
		files: params.files ?? params.cases.map(({ file }) => ({ file })),
		acceptances: [],
		revisions: [],
		retired: [],
	})
}

type UseRow = {
	shape: string
	reds: Red[]
	cases: MovedUseCase[]
	use: MovedEntryUse
}

const USE_ROWS: UseRow[] = [
	{
		shape: 'a flagged red of the target at its hash now',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c1', flags: ['moved'] },
		],
		cases: [{ ...TARGET, caseHash: 'c1' }],
		use: 'carries',
	},
	{
		shape: 'a moved file whose source holds no red',
		reds: [],
		cases: [{ ...TARGET, caseHash: 'c1', movedFile: true }],
		use: 'unused',
	},
	{
		shape: 'a moved file whose source holds a red',
		reds: [{ of: SOURCE, caseHash: 'c1' }],
		cases: [{ ...TARGET, caseHash: 'c9', movedFile: true }],
		use: 'carries',
	},
	{
		shape:
			'a target at the very call the source red froze, no flag yet (the carry waits for tdd red)',
		reds: [{ of: SOURCE, caseHash: 'c1' }],
		cases: [{ ...TARGET, caseHash: 'c1' }],
		use: 'carries',
	},
	{
		shape: 'a target holding its own red at its hash now, no flag',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c2' },
		],
		cases: [{ ...TARGET, caseHash: 'c2' }],
		use: 'superseded',
	},
	{
		shape: 'a target whose own red changed after it',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c2' },
		],
		cases: [{ ...TARGET, caseHash: 'c3' }],
		use: 'in-use',
	},
	{
		shape: 'a stale moved flag on a case that changed',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c2', flags: ['moved'] },
		],
		cases: [{ ...TARGET, caseHash: 'c3' }],
		use: 'in-use',
	},
	{
		shape: 'a source red changed after the target matched the earlier one',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: SOURCE, caseHash: 'c5' },
		],
		cases: [{ ...TARGET, caseHash: 'c1' }],
		use: 'in-use',
	},
	{
		shape: 'both its own red and a flagged red at the hash now',
		reds: [
			{ of: SOURCE, caseHash: 'c1' },
			{ of: TARGET, caseHash: 'c2' },
			{ of: TARGET, caseHash: 'c2', flags: ['moved'] },
		],
		cases: [{ ...TARGET, caseHash: 'c2' }],
		use: 'carries',
	},
	{
		shape: 'a target the change does not list',
		reds: [{ of: SOURCE, caseHash: 'c1' }],
		cases: [],
		use: 'in-use',
	},
	{
		shape: 'a source that holds no red',
		reds: [{ of: TARGET, caseHash: 'c2' }],
		cases: [{ ...TARGET, caseHash: 'c2' }],
		use: 'unused',
	},
]

describe('the use of a moved entry', () => {
	it.each(USE_ROWS)('$shape → $use', (row) => {
		expect(useOf({ reds: row.reds, cases: row.cases })).toBe(row.use)
	})
})

/** The carried entry of A's accept whose evidence is of another version of C's call. */
const UNVERIFIED_CARRIED_ENTRY: DeclaredCaseEntry = {
	case: LABEL_C,
	reason: CARRY_REASON,
	carriedFrom: LABEL_A,
	unverified: UNVERIFIED_WHY.caseChanged,
	unverifiedKind: 'other-version',
}

type CarriedRow = {
	entry: LotMovedEntry
	entries: LotMovedEntry[]
	acceptance: DeclaredCaseEntry
	use: MovedEntryUse
}

const CARRIED_ROWS: Record<string, CarriedRow> = {
	"A's accept verifies for C, the entry A→C → carries-accept": {
		entry: MOVE_A_TO_C,
		entries: [MOVE_A_TO_C],
		acceptance: CARRIED_ENTRY,
		use: 'carries-accept',
	},
	"A's accept verifies for C through A→B→C, the entry B→C → carries-accept": {
		entry: MOVE_B_TO_C,
		entries: [MOVE_A_TO_B, MOVE_B_TO_C],
		acceptance: CARRIED_ENTRY,
		use: 'carries-accept',
	},
	"A's accept verifies for C through A→B→C, the entry A→B (B gone) → carries-accept": {
		entry: MOVE_A_TO_B,
		entries: [MOVE_A_TO_B, MOVE_B_TO_C],
		acceptance: CARRIED_ENTRY,
		use: 'carries-accept',
	},
	'C holds its own verified accept, no carriedFrom, the entry A→C → unused': {
		entry: MOVE_A_TO_C,
		entries: [MOVE_A_TO_C],
		acceptance: { case: LABEL_C, reason: CARRY_REASON, evidence: 'person person-a' },
		use: 'unused',
	},
	"A's accept does not verify for C (other-version), the entry A→C → unused": {
		entry: MOVE_A_TO_C,
		entries: [MOVE_A_TO_C],
		acceptance: UNVERIFIED_CARRIED_ENTRY,
		use: 'unused',
	},
}

describe('the use of a moved entry whose source holds an accept and no red', () => {
	for (const [name, row] of Object.entries(CARRIED_ROWS))
		it(name, () => {
			const use = movedEntryUseOf({
				entry: row.entry,
				entries: row.entries,
				ledger: { version: 3, entries: [] },
				cases: [
					{
						...CASE_C,
						body: BODY_C,
						caseHash: caseHashOfBody({ name: CASE_C.name, body: BODY_C }),
					},
				],
				files: [{ file: CASE_C.file }],
				acceptances: [row.acceptance],
				revisions: [],
				retired: [],
			})

			expect(use).toBe(row.use)
		})
})

const REVISION_REASON = 'the review asked for the call to be extended'
const TARGET_LABEL = `${TO_FILE}::${TARGET.name}`

/** A receipt of `kind` of a case at `caseHash`: the source's red, the target's own red or its revised receipt. */
function receiptOf(params: {
	of: typeof SOURCE
	kind: 'red' | 'revised'
	caseHash: string
}): TddLedger['entries'][number] {
	return {
		kind: params.kind,
		...params.of,
		testFileHash: 'f',
		caseHash: params.caseHash,
		productionHash: 'p',
		at: '2026-12-20T00:00:00.000Z',
	}
}

type RevisedRow = {
	/** The hash the target has now. */
	targetHash: string
	/** The entries the lot file declares revised. */
	revisions: LotCaseEntry[]
	use: MovedEntryUse
}

const DECLARED: LotCaseEntry[] = [{ case: TARGET_LABEL, reason: REVISION_REASON }]

const REVISED_ROWS: Record<string, RevisedRow> = {
	'the target holds a counted revised receipt at its hash now, its entry declared revised → superseded':
		{ targetHash: 'c2', revisions: DECLARED, use: 'superseded' },
	'the target holds a revised receipt at its hash now, no entry declared revised → in-use': {
		targetHash: 'c2',
		revisions: [],
		use: 'in-use',
	},
	'the target holds a counted revised receipt at c2 but is at c3 now, its entry declared revised → in-use':
		{ targetHash: 'c3', revisions: DECLARED, use: 'in-use' },
}

describe('the use of a moved entry whose target is edited under a revised entry', () => {
	for (const [name, row] of Object.entries(REVISED_ROWS))
		it(name, () => {
			const use = movedEntryUseOf({
				entry: ENTRY,
				ledger: {
					version: 3,
					entries: [
						receiptOf({ of: SOURCE, kind: 'red', caseHash: 'c1' }),
						receiptOf({ of: TARGET, kind: 'revised', caseHash: 'c2' }),
					],
				},
				cases: [{ ...TARGET, caseHash: row.targetHash }],
				files: [{ file: TARGET.file }],
				acceptances: [],
				revisions: row.revisions,
				retired: [],
			})

			expect(use).toBe(row.use)
		})
})
