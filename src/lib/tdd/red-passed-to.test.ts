/** Which source reds a `moved` entry retires through its targets, and the lot declarations read beside it. */
import {
	BODY_C,
	CARRY_REASON,
	CASE_A,
	CASE_B,
	CASE_C,
	LABEL_A,
	LABEL_B,
	LABEL_C,
	MOVE_A_TO_B,
	MOVE_A_TO_C,
} from '../../../test/accept-chain.constants.ts'
import {
	ACCEPT_REASON,
	LABEL,
	NOW_HASH,
	TEST_CASE,
} from '../../../test/accept-standing-fixtures.constants.ts'
import { ledgerOf } from '../../../test/accept-standing-fixtures.ts'
import { presenceOf } from '../../../test/presence.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { shellWord } from '../shell-quote.ts'
import { acceptStandingOf } from './accept-standing.ts'
import { unaccountedRedsOf } from './green-books.ts'
import { movedEntryReadsOf, movedEntryUseOf } from './moved-entry-use.ts'
import { EVERY_CASE_TARGETED } from './orphaned-reds.constants.ts'
import { caseHashOfBody } from './select-cases.ts'
import { declaredPathRefusalOf } from './test-code-presence.ts'

import { describe, expect, it } from 'vitest'

import type { MovedEntryReadsParams, MovedUseCase } from './moved-entry-use.types.ts'
import type {
	DeclaredCaseEntry,
	LotMovedEntry,
	RunCase,
	TddReceipt,
	TestCaseId,
} from './tdd.types.ts'

const AT = '2026-12-20T00:00:00.000Z'
const LATER_AT = '2026-12-21T00:00:00.000Z'
/** The hash A's red froze: A's name over the call C holds. */
const A_CALL_HASH = caseHashOfBody({ name: CASE_A.name, body: BODY_C })
/** C at that call, under its own name. */
const SAME_CALL_C: MovedUseCase = {
	...CASE_C,
	body: BODY_C,
	caseHash: caseHashOfBody({ name: CASE_C.name, body: BODY_C }),
}

/** A receipt of `testCase` of `kind` at `caseHash`. */
function receiptFor(params: {
	testCase: TestCaseId
	kind: TddReceipt['kind']
	caseHash: string
	at?: string
	moved?: true
}): TddReceipt {
	const { testCase } = params
	return {
		file: testCase.file,
		name: testCase.name,
		project: testCase.project,
		kind: params.kind,
		testFileHash: 'f',
		caseHash: params.caseHash,
		productionHash: 'p',
		at: params.at ?? AT,
		...(params.moved && { flags: ['moved' as const] }),
	}
}

/** The verified accept of `label`. */
function acceptOf(label: string): DeclaredCaseEntry {
	return { case: label, reason: CARRY_REASON, evidence: 'person person-a' }
}

/** The reading of the entries over `receipts`, every case judged unless `judged` says. */
function readsOf(
	params: Partial<MovedEntryReadsParams> & {
		moves: LotMovedEntry[]
		receipts: TddReceipt[]
		cases: MovedUseCase[]
	},
) {
	const { receipts, ...rest } = params
	return movedEntryReadsOf({
		ledger: ledgerOf(receipts),
		files: [...new Set(rest.cases.map((testCase) => testCase.file))].map((file) => ({ file })),
		acceptances: [],
		revisions: [],
		retired: [],
		judged: () => true,
		...rest,
	})
}

const A_RED = receiptFor({ testCase: CASE_A, kind: 'red', caseHash: A_CALL_HASH })

describe('movedEntryReadsOf, a target at the call of the source red', () => {
	it('C holds an unchanged receipt at its hash → A owed', () => {
		const [read] = readsOf({
			moves: [MOVE_A_TO_C],
			receipts: [
				A_RED,
				receiptFor({ testCase: CASE_C, kind: 'unchanged', caseHash: SAME_CALL_C.caseHash ?? '' }),
			],
			cases: [SAME_CALL_C],
		})

		expect(read.owedLabels).toEqual([LABEL_A])
	})

	it('C holds no receipt and is not judged → A owed', () => {
		const [read] = readsOf({
			moves: [MOVE_A_TO_C],
			receipts: [A_RED],
			cases: [SAME_CALL_C],
			judged: () => false,
		})

		expect(read.owedLabels).toEqual([LABEL_A])
	})

	it('C accepted → the entry reads in-use', () => {
		const [read] = readsOf({
			moves: [MOVE_A_TO_C],
			receipts: [
				A_RED,
				receiptFor({ testCase: CASE_C, kind: 'accepted', caseHash: SAME_CALL_C.caseHash ?? '' }),
			],
			cases: [SAME_CALL_C],
			acceptances: [acceptOf(LABEL_C)],
		})

		expect(read.use).toBe('in-use')
	})
})

function oneAt(file: string): TestCaseId {
	return { file, name: 'D > ex', project: '' }
}

function twoAt(file: string): TestCaseId {
	return { file, name: 'D > why', project: '' }
}

/** `testCase` as a run reports it at `caseHash`, passed. */
function runCaseOf(params: { testCase: TestCaseId; caseHash: string }): RunCase {
	return {
		...params.testCase,
		state: 'passed',
		caseHash: params.caseHash,
		body: BODY_C,
		ofChange: true,
		ofBase: false,
	}
}

describe('movedEntryReadsOf, the sources an entry retires', () => {
	it('A in unit and node, C [unit] holds the moved red, C [node] accepted → only A [unit] retired', () => {
		const unit = { ...CASE_A, project: 'unit' }
		const node = { ...CASE_A, project: 'node' }
		const hash = SAME_CALL_C.caseHash ?? ''

		const [read] = readsOf({
			moves: [MOVE_A_TO_C],
			receipts: [
				receiptFor({ testCase: unit, kind: 'red', caseHash: A_CALL_HASH }),
				receiptFor({ testCase: node, kind: 'red', caseHash: A_CALL_HASH }),
				receiptFor({
					testCase: { ...CASE_C, project: 'unit' },
					kind: 'red',
					caseHash: hash,
					moved: true,
				}),
				receiptFor({
					testCase: { ...CASE_C, project: 'node' },
					kind: 'accepted',
					caseHash: hash,
				}),
			],
			cases: [
				{ ...SAME_CALL_C, project: 'unit' },
				{ ...SAME_CALL_C, project: 'node' },
			],
			acceptances: [acceptOf(`${LABEL_C} [node]`)],
		})

		expect(read.retiredLabels).toEqual([`${LABEL_A} [unit]`])
	})

	it("A->C and X->C, C holds A's moved red → each entry retires its own source", () => {
		const other: TestCaseId = { file: 'src/x.test.ts', name: 'D > ex', project: '' }
		const otherLabel = `${other.file}::${other.name}`
		const otherToC: LotMovedEntry = { from: otherLabel, to: LABEL_C, reason: 'moved' }

		const reads = readsOf({
			moves: [MOVE_A_TO_C, otherToC],
			receipts: [
				A_RED,
				receiptFor({ testCase: other, kind: 'red', caseHash: 'x1' }),
				receiptFor({
					testCase: CASE_C,
					kind: 'red',
					caseHash: SAME_CALL_C.caseHash ?? '',
					moved: true,
				}),
			],
			cases: [SAME_CALL_C],
		})

		expect(reads.map((read) => read.retiredLabels)).toEqual([[LABEL_A], [otherLabel]])
	})

	it("a file entry, one case red on its own in the new file, the other accepted weak → the other case's source owed", () => {
		const from = 'src/a.test.ts'
		const to = 'src/c.test.ts'

		const [read] = readsOf({
			moves: [{ from, to, reason: 'moved' }],
			receipts: [
				receiptFor({ testCase: oneAt(from), kind: 'red', caseHash: 'x1' }),
				receiptFor({ testCase: twoAt(from), kind: 'red', caseHash: 'y1' }),
				receiptFor({ testCase: oneAt(to), kind: 'red', caseHash: 'x2', at: LATER_AT }),
				receiptFor({ testCase: twoAt(to), kind: 'accepted', caseHash: 'y2', at: LATER_AT }),
			],
			cases: [
				{ ...oneAt(to), caseHash: 'x2' },
				{ ...twoAt(to), caseHash: 'y2' },
			],
			acceptances: [acceptOf(`${to}::D > why`)],
		})

		expect(read.owedLabels).toEqual([`${from}::D > why`])
	})

	it('A moved to B and to C, B accepted, C holds the moved red → the books owe no A', () => {
		const hash = SAME_CALL_C.caseHash ?? ''
		const bHash = caseHashOfBody({ name: CASE_B.name, body: BODY_C })
		const cases = [
			runCaseOf({ testCase: CASE_B, caseHash: bHash }),
			runCaseOf({ testCase: CASE_C, caseHash: hash }),
		]

		const owed = unaccountedRedsOf({
			ledger: ledgerOf([
				A_RED,
				receiptFor({ testCase: CASE_B, kind: 'accepted', caseHash: bHash }),
				receiptFor({ testCase: CASE_C, kind: 'red', caseHash: hash, moved: true }),
			]),
			root: temporaryFolder('red-passed-'),
			base: 'HEAD',
			files: [CASE_B, CASE_C].map(({ file }) => ({ file, testFileHash: 'f', movedFile: false })),
			targets: EVERY_CASE_TARGETED,
			cases,
			accounted: new Set([LABEL_B, LABEL_C]),
			moves: [MOVE_A_TO_B, MOVE_A_TO_C],
			acceptances: [acceptOf(LABEL_B)],
			revisions: [],
			retired: [],
			projectsRunning: () => undefined,
		})

		expect(owed).toEqual([])
	})
})

describe('movedEntryUseOf, projects', () => {
	it('an entry from a [unit] case to a [node] case at the same call → in-use', () => {
		const use = movedEntryUseOf({
			entry: { from: `${LABEL_A} [unit]`, to: `${LABEL_C} [node]`, reason: 'moved' },
			ledger: ledgerOf([{ ...A_RED, project: 'unit' }]),
			cases: [{ ...SAME_CALL_C, project: 'node' }],
			files: [{ file: CASE_C.file }],
			acceptances: [],
			revisions: [],
			retired: [],
		})

		expect(use).toBe('in-use')
	})
})

describe('acceptStandingOf, two entries of one label', () => {
	it('the first of another version, the second verified, no receipt → receipt-not-written', () => {
		const standing = acceptStandingOf({
			testCase: TEST_CASE,
			caseHash: NOW_HASH,
			declared: [
				{
					case: LABEL,
					reason: ACCEPT_REASON,
					unverified: 'why of other-version',
					unverifiedKind: 'other-version',
				},
				{ case: LABEL, reason: ACCEPT_REASON, evidence: 'base' },
			],
			counting: [],
			proven: false,
		})

		expect(standing).toBe('receipt-not-written')
	})
})

describe(
	'declaredPathRefusalOf, a rename within one file',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('an absent file with no receipts → refused as unknown', () => {
			const root = createScratchRepository({ 'src/add.ts': 'export {}\n' })
			const from = 'src/never.test.ts::D > one'
			const to = 'src/never.test.ts::D > two'

			const refusal = declaredPathRefusalOf({
				root,
				presence: presenceOf({ root, base: 'HEAD' }),
				ledger: ledgerOf([]),
				gone: [],
				moved: [{ from, to, reason: 'a rename' }],
			})

			expect(refusal).toBe(
				`moved entry src/never.test.ts: no such test file at the base, in the change or in the receipts; drop it: dialecte lot moved --remove ${shellWord(from)} ${shellWord(to)}`,
			)
		})
	},
)
