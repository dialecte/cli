import { SCRATCH_BASE, SCRATCH_ROOT } from '../../../test/green-books-scratch.constants.ts'
import { caseLabel } from './case-id.ts'
import { GREEN_BALANCE_REASONS } from './green-books.constants.ts'
import { balanceDetailOf, unaccountedRedsOf } from './green-books.ts'
import { FROZEN_AFTER_RED } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

import type { GreenBalanceReason, GreenBooksFile } from './green-books.types.ts'
import type {
	LotCaseEntry,
	LotMovedEntry,
	ReceiptFlag,
	ReceiptKind,
	ReportedCaseState,
	RunCase,
	TddEntry,
	TddTargets,
	TddReceipt,
} from './tdd.types.ts'

const FILE = 'f.test.ts'
const HASH = 'h1'
const NO_TARGETS: TddTargets = { cases: [], files: [], named: [] }

/** A receipt of case `name` of `file` in `project`. */
function receipt(params: {
	kind: ReceiptKind
	name?: string
	file?: string
	project?: string
	flags?: ReceiptFlag[]
	carried?: boolean
	/** The hash of the test file at the receipt; default `HASH`. */
	fileHash?: string
}): TddReceipt {
	return {
		kind: params.kind,
		file: params.file ?? FILE,
		name: params.name ?? 'x',
		project: params.project ?? 'a',
		testFileHash: params.fileHash ?? HASH,
		caseHash: 'c1',
		productionHash: 'p',
		at: '2026-12-20T00:00:00.000Z',
		...(params.flags && { flags: params.flags }),
		...(params.carried && {
			carriedFrom: { lot: 'older', at: '2026-12-19T00:00:00.000Z' },
		}),
	}
}

/** A case the run reported. */
function ran(params: {
	name?: string
	file?: string
	project?: string
	state?: ReportedCaseState
}): RunCase {
	return {
		file: params.file ?? FILE,
		name: params.name ?? 'x',
		project: params.project ?? 'a',
		state: params.state ?? 'passed',
		caseHash: 'c1',
		body: '',
		ofChange: true,
		ofBase: false,
	}
}

/** The freeze a red run recorded: each file at its hash. */
function freeze(files: Record<string, string>): TddEntry {
	return { kind: 'freeze', files, at: '2026-12-20T00:00:00.000Z' }
}

/** The entry of a red that left the file open at `hash`: one refused row recorded, nothing frozen. */
function openRecord(params: { hash: string }): TddEntry {
	return {
		kind: 'freeze',
		files: {},
		open: {
			[FILE]: {
				hash: params.hash,
				refused: [{ row: `${FILE}::y [a]`, reason: 'it ran green: this test proves nothing yet' }],
			},
		},
		at: '2026-12-20T00:00:00.000Z',
	}
}

function labelOf(params: { name?: string; file?: string; project?: string }): string {
	return caseLabel({
		file: params.file ?? FILE,
		name: params.name ?? 'x',
		project: params.project ?? 'a',
	})
}

const RUN_FILE: GreenBooksFile = {
	file: FILE,
	testFileHash: HASH,
	movedFile: false,
}

const ACCEPT: LotCaseEntry[] = []
const REVISED_X: LotCaseEntry[] = [{ case: `${FILE}::x [a]`, reason: 'the review asked for it' }]

type Row = {
	entries: TddEntry[]
	files?: GreenBooksFile[]
	cases?: RunCase[]
	/** The labels the run accounts for; default: none. */
	accounted?: string[]
	targets?: TddTargets
	moves?: LotMovedEntry[]
	revisions?: LotCaseEntry[]
	projectsRunning?: readonly string[]
	/** The unaccounted cases: label and reason, in order. */
	expected: Array<[string, GreenBalanceReason]>
}

const ROWS: Record<string, Row> = {
	'a red-receipted case the run judged → none': {
		entries: [receipt({ kind: 'red' })],
		cases: [ran({})],
		accounted: [labelOf({})],
		expected: [],
	},
	'red in two projects, the run reports the file in one → the other project is not-run': {
		entries: [receipt({ kind: 'red' }), receipt({ kind: 'red', project: 'b' })],
		cases: [ran({})],
		accounted: [labelOf({})],
		expected: [[labelOf({ project: 'b' }), 'not-run']],
	},
	'a red-receipted case the run reported skipped → not-run': {
		entries: [receipt({ kind: 'red' })],
		cases: [ran({ state: 'skipped' })],
		expected: [[labelOf({}), 'not-run']],
	},
	'a red-receipted case the run reported pending and no one accounted → not-run': {
		entries: [receipt({ kind: 'red' })],
		cases: [ran({ state: 'pending' })],
		expected: [[labelOf({}), 'not-run']],
	},
	'a red-receipted case missing while its project reports another case of the file → left-file': {
		entries: [receipt({ kind: 'red' })],
		cases: [ran({ name: 'y' })],
		accounted: [labelOf({ name: 'y' })],
		expected: [[labelOf({}), 'left-file']],
	},
	'a red-receipted case missing, the file edited since its freeze, another case reported → file-changed before left-file':
		{
			entries: [receipt({ kind: 'red' }), freeze({ [FILE]: HASH })],
			files: [{ ...RUN_FILE, testFileHash: 'h2' }],
			cases: [ran({ name: 'y' })],
			accounted: [labelOf({ name: 'y' })],
			expected: [[labelOf({}), 'file-changed']],
		},
	'a red-receipted case missing, the file as frozen though its red saw other bytes, another case reported → left-file':
		{
			entries: [receipt({ kind: 'red', fileHash: 'h0' }), freeze({ [FILE]: HASH })],
			cases: [ran({ name: 'y' })],
			accounted: [labelOf({ name: 'y' })],
			expected: [[labelOf({}), 'left-file']],
		},
	'a red-receipted case missing, the file differing from its freeze though its red saw the bytes now → file-changed':
		{
			entries: [receipt({ kind: 'red' }), freeze({ [FILE]: 'h0' })],
			expected: [[labelOf({}), 'file-changed']],
		},
	'V11 · a red-receipted case missing, a later red left its file open at the bytes now → file-open, never not-run':
		{
			entries: [receipt({ kind: 'red' }), openRecord({ hash: HASH })],
			expected: [[labelOf({}), 'file-open']],
		},
	'V11 · a red-receipted case missing, its file edited since the red that left it open → file-open, never file-changed':
		{
			entries: [receipt({ kind: 'red', fileHash: 'h0' }), openRecord({ hash: 'h0' })],
			expected: [[labelOf({}), 'file-open']],
		},
	'a red at other bytes then a counted revised proof at the bytes now, never frozen, the case absent → not-run':
		{
			entries: [receipt({ kind: 'red', fileHash: 'h0' }), receipt({ kind: 'revised' })],
			revisions: REVISED_X,
			expected: [[labelOf({}), 'not-run']],
		},
	'a moved-with-bytes file, hash differs, its project reports another case → left-file': {
		entries: [receipt({ kind: 'red' })],
		files: [{ ...RUN_FILE, testFileHash: 'h2', movedFile: true }],
		cases: [ran({ name: 'y' })],
		accounted: [labelOf({ name: 'y' })],
		expected: [[labelOf({}), 'left-file']],
	},
	'a moved-with-bytes file, hash differs, its project reports no case of it → not-run': {
		entries: [receipt({ kind: 'red' })],
		files: [{ ...RUN_FILE, testFileHash: 'h2', movedFile: true }],
		expected: [[labelOf({}), 'not-run']],
	},
	'a red then a green, the case absent now → not-run': {
		entries: [receipt({ kind: 'red' }), receipt({ kind: 'green' })],
		expected: [[labelOf({}), 'not-run']],
	},
	'a red, a green and a red again, the case absent → not-run': {
		entries: [receipt({ kind: 'red' }), receipt({ kind: 'green' }), receipt({ kind: 'red' })],
		expected: [[labelOf({}), 'not-run']],
	},
	'a red then a refused receipt, the case absent → not-run': {
		entries: [receipt({ kind: 'red' }), receipt({ kind: 'refused' })],
		expected: [[labelOf({}), 'not-run']],
	},
	'only a rollback-flagged red, the case absent → none': {
		entries: [receipt({ kind: 'red', flags: ['rollback'] })],
		expected: [],
	},
	'a red then a rollback-flagged green, the case absent → not-run': {
		entries: [receipt({ kind: 'red' }), receipt({ kind: 'green', flags: ['rollback'] })],
		expected: [[labelOf({}), 'not-run']],
	},
	'only an unchanged proof, no red, the case absent → none': {
		entries: [receipt({ kind: 'unchanged' })],
		expected: [],
	},
	'only an accepted proof, no red, the case absent → none': {
		entries: [receipt({ kind: 'accepted' })],
		expected: [],
	},
	'a red then a counted revised proof, the case absent → not-run': {
		entries: [receipt({ kind: 'red' }), receipt({ kind: 'revised' })],
		revisions: REVISED_X,
		expected: [[labelOf({}), 'not-run']],
	},
	'a red-receipted case in a file the targeted run does not name → none': {
		entries: [receipt({ kind: 'red', file: 'other.test.ts' })],
		targets: { cases: [{ file: FILE, name: 'x' }], files: [], named: [] },
		expected: [],
	},
	'targets name one case, absent, and another red-receipted case absent → only the named one is not-run':
		{
			entries: [receipt({ kind: 'red' }), receipt({ kind: 'red', name: 'y' })],
			targets: { cases: [{ file: FILE, name: 'x' }], files: [], named: [] },
			expected: [[labelOf({}), 'not-run']],
		},
	'a case-form moved entry names the missing case as the new one’s source → none': {
		entries: [receipt({ kind: 'red', name: 'old' })],
		cases: [ran({ name: 'new' })],
		accounted: [labelOf({ name: 'new' })],
		moves: [{ from: `${FILE}::old`, to: `${FILE}::new`, reason: 'renamed' }],
		expected: [],
	},
	'a case-form moved entry whose new case the run does not report, another case reported → left-file':
		{
			entries: [receipt({ kind: 'red', name: 'old' })],
			cases: [ran({ name: 'y' })],
			accounted: [labelOf({ name: 'y' })],
			moves: [{ from: `${FILE}::old`, to: `${FILE}::new`, reason: 'renamed' }],
			expected: [[labelOf({ name: 'old' }), 'left-file']],
		},
	'a file-form moved entry, the old file still run with other cases, the case moved → none': {
		entries: [receipt({ kind: 'red', file: 'old.test.ts' })],
		files: [
			{ file: 'old.test.ts', testFileHash: HASH, movedFile: false },
			{ file: 'new.test.ts', testFileHash: HASH, movedFile: false },
		],
		cases: [ran({ file: 'old.test.ts', name: 'other' }), ran({ file: 'new.test.ts' })],
		accounted: [labelOf({ file: 'old.test.ts', name: 'other' }), labelOf({ file: 'new.test.ts' })],
		moves: [{ from: 'old.test.ts', to: 'new.test.ts', reason: 'file renamed' }],
		expected: [],
	},
	'no case of the file in any project and an unknown selection → not-run': {
		entries: [receipt({ kind: 'red' })],
		expected: [[labelOf({}), 'not-run']],
	},
	'a duplicate member the run listed unjudged → none': {
		entries: [receipt({ kind: 'red' })],
		cases: [ran({ state: 'skipped' })],
		accounted: [labelOf({})],
		expected: [],
	},
	'a carried red, the case absent → not-run': {
		entries: [receipt({ kind: 'red', carried: true })],
		expected: [[labelOf({}), 'not-run']],
	},
	'a runner without projects, the file unlisted → not-run': {
		entries: [receipt({ kind: 'red', project: '' })],
		expected: [[labelOf({ project: '' }), 'not-run']],
	},
	'a red then a revised receipt without a verified revised entry, the case absent → not-run': {
		entries: [receipt({ kind: 'red' }), receipt({ kind: 'revised' })],
		revisions: [],
		expected: [[labelOf({}), 'not-run']],
	},
	'three unaccounted cases of two files → the admission’s file order, then first receipt': {
		entries: [
			receipt({ kind: 'red', file: 'f2.test.ts', name: 'p' }),
			receipt({ kind: 'red', file: 'f1.test.ts', name: 'r' }),
			receipt({ kind: 'red', file: 'f1.test.ts', name: 'q' }),
		],
		files: [
			{ file: 'f1.test.ts', testFileHash: HASH, movedFile: false },
			{ file: 'f2.test.ts', testFileHash: HASH, movedFile: false },
		],
		expected: [
			[labelOf({ file: 'f1.test.ts', name: 'r' }), 'not-run'],
			[labelOf({ file: 'f1.test.ts', name: 'q' }), 'not-run'],
			[labelOf({ file: 'f2.test.ts', name: 'p' }), 'not-run'],
		],
	},
	'the green runs the file in project a only, the red is in b → project-not-run': {
		entries: [receipt({ kind: 'red', project: 'b' })],
		projectsRunning: ['a'],
		expected: [[labelOf({ project: 'b' }), 'project-not-run']],
	},
	'the green runs the file in a and b, the red is in b, no case reported there → not-run': {
		entries: [receipt({ kind: 'red', project: 'b' })],
		projectsRunning: ['a', 'b'],
		expected: [[labelOf({ project: 'b' }), 'not-run']],
	},
}

describe('unaccountedRedsOf', () => {
	for (const [name, row] of Object.entries(ROWS))
		it(name, () => {
			const unaccounted = unaccountedRedsOf({
				ledger: { version: 3, entries: row.entries },
				root: SCRATCH_ROOT,
				base: SCRATCH_BASE,
				files: row.files ?? [RUN_FILE],
				targets: row.targets ?? NO_TARGETS,
				cases: row.cases ?? [],
				accounted: new Set(row.accounted ?? []),
				moves: row.moves ?? [],
				acceptances: ACCEPT,
				revisions: row.revisions ?? [],
				retired: [],
				projectsRunning: (file) => (file === FILE ? row.projectsRunning : undefined),
			})
			expect(unaccounted.map(({ testCase, reason }) => [caseLabel(testCase), reason])).toEqual(
				row.expected,
			)
		})
})

describe('balanceDetailOf', () => {
	const ROWS: Record<string, { reason: GreenBalanceReason; detail: string }> = {
		'not-run → the not-run detail': {
			reason: 'not-run',
			detail: GREEN_BALANCE_REASONS.notRun,
		},
		'left-file → the left-file detail': {
			reason: 'left-file',
			detail: GREEN_BALANCE_REASONS.leftFile,
		},
		'project-not-run → the project-not-run detail': {
			reason: 'project-not-run',
			detail: GREEN_BALANCE_REASONS.projectNotRun,
		},
		'file-changed → the frozen-after-red detail': {
			reason: 'file-changed',
			detail: FROZEN_AFTER_RED,
		},
	}
	for (const [name, { reason, detail }] of Object.entries(ROWS))
		it(name, () => {
			expect(balanceDetailOf(reason)).toBe(detail)
		})
})
