/**
 * The readers of a moved chain agree (D5): the gate's `unused moved entry` note, `movedEntryUseOf`, `unaccountedRedsOf`
 * and the accept a move carries read one chain, start where the entry starts, and carry a project through its hops.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import {
	BODY_C,
	CARRIED_ENTRY,
	CARRY_REASON,
	CASE_A,
	CASE_B,
	CASE_C,
	LABEL_A,
	LABEL_C,
	MOVE_A_TO_B,
	MOVE_A_TO_C,
	MOVE_B_TO_C,
} from '../../test/accept-chain.constants.ts'
import { ledgerOf } from '../../test/accept-standing-fixtures.ts'
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { SCRATCH_BASE, SCRATCH_ROOT } from '../../test/green-books-scratch.constants.ts'
import { temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { createLotVitestPackage, reviseInStation } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { appendAcceptLine } from '../lib/tdd/accept-evidence.ts'
import { caseLabel } from '../lib/tdd/case-id.ts'
import { checkTddReceipts } from '../lib/tdd/check-tdd-receipts.ts'
import { unaccountedRedsOf } from '../lib/tdd/green-books.ts'
import { readAcceptances } from '../lib/tdd/lot-declaration.ts'
import { movedEntryUseOf } from '../lib/tdd/moved-entry-use.ts'
import { caseHashOfBody } from '../lib/tdd/select-cases.ts'
import { UNVERIFIED_WHY } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'
import type { GreenBooksFile } from '../lib/tdd/green-books.types.ts'
import type {
	LotMovedEntry,
	ReceiptFlag,
	RunCase,
	TddLedger,
	TddReceipt,
	TestCaseId,
} from '../lib/tdd/tdd.types.ts'

const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const X_TITLE = 'one plus two → three'
const X_CALL = 'expect(add(1, 2)).toBe(3)'
const EDITED_ASSERTION = 'expect(add(1, 2)).toBe(3); expect(add(0, 0)).toBe(0)'
const A_FILE_LABEL = `src/a.test.ts::add > ${X_TITLE}`
const B_FILE_LABEL = `src/b.test.ts::add > ${X_TITLE}`
const C_FILE_LABEL = `src/c.test.ts::add > ${X_TITLE}`
const REVISION_REASON = 'the review asked for a second assertion'
const MOVE_REASON = 'a split'
const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }

/** A test file of one case in `describe('add')`, its call `assertion`. */
function testText(assertion: string): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		`\tit('${X_TITLE}', () => { ${assertion} })`,
		'})',
		'',
	].join('\n')
}

/** A real lot whose base holds `files` and the package's one passing gate step; its worktree runs the cases. */
function lotOf(files: Record<string, string>): Promise<RebuiltLot> {
	return rebuiltLot({
		committed: files,
		source: { canned: true },
		rebuilt: {},
		from: false,
	})
}

/** The lot file of the worktree with its `moved` list set to `moved`, every other key kept. */
function declareMoved(params: { root: string; moved: LotMovedEntry[] }): void {
	const lotFile = join(params.root, '.dialecte/lot.json')
	const declared = existsSync(lotFile)
		? (JSON.parse(readFileSync(lotFile, 'utf8')) as Record<string, unknown>)
		: {}
	writeFileSync(lotFile, JSON.stringify({ ...declared, moved: params.moved }))
}

/** The gate's `tdd` step over the worktree: the `unused moved entry` lines it prints. */
async function unusedMovedLinesOf(root: string): Promise<string[]> {
	const check = await checkTddReceipts({
		root,
		packageJson: readPackageJson(root),
		measureLot: true,
	})
	return [...(check.lines ?? []), ...(check.details ?? [])].filter((line) =>
		line.includes('unused moved entry'),
	)
}

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('the gate over a moved chain', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('A red, B never run, C revised and red on base, entries A->B and B->C → no unused moved entry line', async () => {
		const lot = await lotOf({ 'src/add.ts': STUB })
		const root = lot.worktree
		writeFiles({ root, files: { 'src/a.test.ts': testText(X_CALL) } })
		await tddIn({ cwd: root, argv: ['red'] })
		rmSync(join(root, 'src/a.test.ts'))
		writeFiles({ root, files: { 'src/c.test.ts': testText(EDITED_ASSERTION) } })
		declareMoved({
			root,
			moved: [
				{ from: A_FILE_LABEL, to: B_FILE_LABEL, reason: MOVE_REASON },
				{ from: B_FILE_LABEL, to: C_FILE_LABEL, reason: MOVE_REASON },
			],
		})
		await reviseInStation({
			root,
			lot: { name: basename(lot.lotFolder) },
			entries: [{ case: C_FILE_LABEL, reason: REVISION_REASON }],
		})
		writeFileSync(join(root, 'src/add.ts'), DONE)
		await tddIn({ cwd: root, argv: ['red'] })

		const unused = await unusedMovedLinesOf(root)

		expect(unused).toEqual([])
	})

	it('A red-less, entry A->C, C revised and holding its revised receipt at its hash → no unused moved entry line', async () => {
		const lot = await lotOf({
			'src/add.ts': DONE,
			'src/c.test.ts': testText(X_CALL),
			'src/a.test.ts': testText(X_CALL).replace(X_TITLE, 'a base case'),
		})
		const root = lot.worktree
		rmSync(join(root, 'src/a.test.ts'))
		writeFiles({ root, files: { 'src/c.test.ts': testText(EDITED_ASSERTION) } })
		await reviseInStation({
			root,
			lot: { name: basename(lot.lotFolder) },
			entries: [{ case: C_FILE_LABEL, reason: REVISION_REASON }],
		})
		await tddIn({ cwd: root, argv: ['red'] })
		declareMoved({ root, moved: [{ from: A_FILE_LABEL, to: C_FILE_LABEL, reason: MOVE_REASON }] })

		const unused = await unusedMovedLinesOf(root)

		expect(unused).toEqual([])
	})
})

/** The ledger of the counting reds `receipts` name, in order. */
function redsOf(
	receipts: ReadonlyArray<{ testCase: TestCaseId; caseHash: string; flags?: ReceiptFlag[] }>,
): TddLedger {
	return {
		version: 3,
		entries: receipts.map((receipt): TddReceipt => ({
			kind: 'red',
			...receipt.testCase,
			testFileHash: 'f',
			caseHash: receipt.caseHash,
			productionHash: 'p',
			at: '2026-12-20T00:00:00.000Z',
			...(receipt.flags && { flags: receipt.flags }),
		})),
	}
}

/** C as the accept rows name it: describe D, test three. */
const TITLED_C_TEST = [
	"import { describe, expect, it } from 'vitest'",
	"describe('D', () => {",
	"\tit('three', () => { expect(1 + 1).toBe(2) })",
	'})',
	'',
].join('\n')

const BODY_AT_C = { body: BODY_C, caseHash: caseHashOfBody({ name: CASE_C.name, body: BODY_C }) }

describe('movedEntryUseOf, the accept a move carries', () => {
	it("A's carried accept verified for C, a second entry X->C with a red of X → X->C is not carries-accept and still owes X's red", () => {
		const source: TestCaseId = { file: 'src/x.test.ts', name: 'D > ex', project: '' }
		const sourceToC: LotMovedEntry = {
			from: 'src/x.test.ts::D > ex',
			to: LABEL_C,
			reason: 'moved',
		}

		const use = movedEntryUseOf({
			entry: sourceToC,
			entries: [MOVE_A_TO_C, sourceToC],
			ledger: redsOf([{ testCase: source, caseHash: 'c1' }]),
			cases: [{ ...CASE_C, ...BODY_AT_C, caseHash: 'c9' }],
			files: [{ file: CASE_C.file }],
			acceptances: [CARRIED_ENTRY],
			revisions: [],
			retired: [],
		})

		expect(use).toBe('in-use')
	})

	it('A accepted in unit, entries A->B and B->C unsuffixed, `A [unit]` and `C [unit]` → B->C reads carries-accept', () => {
		const target: TestCaseId = { ...CASE_C, project: 'unit' }

		const use = movedEntryUseOf({
			entry: MOVE_B_TO_C,
			entries: [MOVE_A_TO_B, MOVE_B_TO_C],
			ledger: ledgerOf([]),
			cases: [{ ...target, ...BODY_AT_C }],
			files: [{ file: CASE_C.file }],
			acceptances: [
				{
					case: `${LABEL_C} [unit]`,
					reason: CARRY_REASON,
					evidence: 'person person-a',
					carriedFrom: `${LABEL_A} [unit]`,
				},
			],
			revisions: [],
			retired: [],
		})

		expect(use).toBe('carries-accept')
	})
})

describe('movedEntryUseOf, a chain read from the entry', () => {
	const CHAIN_FILES = [{ file: CASE_C.file }]

	it('A red, B never run, C neither revised nor proven, entries A->B and B->C → B->C reads in-use', () => {
		const use = movedEntryUseOf({
			entry: MOVE_B_TO_C,
			entries: [MOVE_A_TO_B, MOVE_B_TO_C],
			ledger: redsOf([{ testCase: CASE_A, caseHash: 'c1' }]),
			cases: [{ ...CASE_C, caseHash: 'c9' }],
			files: CHAIN_FILES,
			acceptances: [],
			revisions: [],
			retired: [],
		})

		expect(use).toBe('in-use')
	})

	it('a red of the case titled `A [x]` (a title, no project), entry `A [x]`->C, C at another hash → in-use', () => {
		const source: TestCaseId = { file: 'src/a.test.ts', name: 'D > one [x]', project: '' }

		const use = movedEntryUseOf({
			entry: { from: 'src/a.test.ts::D > one [x]', to: LABEL_C, reason: 'moved' },
			ledger: redsOf([{ testCase: source, caseHash: 'c1' }]),
			cases: [{ ...CASE_C, caseHash: 'c9' }],
			files: CHAIN_FILES,
			acceptances: [],
			revisions: [],
			retired: [],
		})

		expect(use).toBe('in-use')
	})

	it('an entry written with a curly quote over a red of the straight-quote case, C at another hash → in-use', () => {
		const source: TestCaseId = { file: 'src/a.test.ts', name: "D > it's here", project: '' }

		const use = movedEntryUseOf({
			entry: { from: 'src/a.test.ts::D > it\u2019s here', to: LABEL_C, reason: 'moved' },
			ledger: redsOf([{ testCase: source, caseHash: 'c1' }]),
			cases: [{ ...CASE_C, caseHash: 'c9' }],
			files: CHAIN_FILES,
			acceptances: [],
			revisions: [],
			retired: [],
		})

		expect(use).toBe('in-use')
	})

	it('A [unit] red, entries A->B and B->C unsuffixed, the change holds B [node] and C [unit] at the red hash → A->B reads carries through C [unit]', () => {
		const sourceUnit: TestCaseId = { ...CASE_A, project: 'unit' }

		const use = movedEntryUseOf({
			entry: MOVE_A_TO_B,
			entries: [MOVE_A_TO_B, MOVE_B_TO_C],
			ledger: redsOf([{ testCase: sourceUnit, caseHash: 'c1' }]),
			cases: [
				{ ...CASE_B, project: 'node', caseHash: 'b9' },
				{ ...CASE_C, project: 'unit', caseHash: 'c1' },
			],
			files: [{ file: CASE_B.file }, { file: CASE_C.file }],
			acceptances: [],
			revisions: [],
			retired: [],
		})

		expect(use).toBe('carries')
	})
})

/** The package root whose lot file declares A's accept, and the lot store holding A's person accept line. */
function acceptedSourceOf(): { root: string; lotFolder: string } {
	const root = temporaryFolder('dialecte-chain-model-')
	writeFiles({
		root,
		files: {
			'.dialecte/lot.json': JSON.stringify({ accept: [{ case: LABEL_A, reason: CARRY_REASON }] }),
		},
	})
	const lotFolder = temporaryFolder('dialecte-chain-model-store-')
	appendAcceptLine({
		lotFolder,
		line: {
			kind: 'accept',
			package: '',
			case: LABEL_A,
			caseHash: caseHashOfBody({ name: CASE_A.name, body: BODY_C }),
			fileHash: 'f'.repeat(64),
			evidence: 'person',
			reason: CARRY_REASON,
			at: '2026-12-20T00:00:00.000Z',
			by: 'person-a',
		},
	})
	return { root, lotFolder }
}

/** `readAcceptances` of A's accept moved to C, A out of the change, C holding `BODY_C` and the ledger `ledger`. */
function carriedReadOf(params: { root: string; lotFolder: string; ledger: TddLedger }) {
	return readAcceptances({
		root: params.root,
		lotFolder: params.lotFolder,
		current: new Map([[LABEL_C, { testCase: CASE_C, current: { caseHash: BODY_AT_C.caseHash } }]]),
		ledger: params.ledger,
		moves: [MOVE_A_TO_C],
		bodyOf: (testCase) => (testCase.file === CASE_C.file ? BODY_C : undefined),
		inChange: [CASE_C],
	})
}

describe('readAcceptances, an accept carried to a case holding its own red', () => {
	it('an accept carried A->C while C holds its own counting red → unverified: has a red receipt', () => {
		const { root, lotFolder } = acceptedSourceOf()

		const read = carriedReadOf({
			root,
			lotFolder,
			ledger: redsOf([{ testCase: CASE_C, caseHash: 'c1' }]),
		})

		expect(read).toEqual([
			{
				case: LABEL_C,
				reason: CARRY_REASON,
				carriedFrom: LABEL_A,
				unverified: expect.stringContaining('has a red receipt'),
				unverifiedKind: 'no-evidence',
			},
		])
	})

	it(
		'the same with C revised → the entry reads retired: revised',
		{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
		async () => {
			const { root, lot } = createLotVitestPackage({
				dialecte: GATE_CONFIG,
				files: { 'src/add.ts': DONE },
			})
			writeFiles({
				root,
				files: {
					'src/c.test.ts': TITLED_C_TEST,
					'.dialecte/lot.json': JSON.stringify({
						accept: [{ case: LABEL_A, reason: CARRY_REASON }],
					}),
				},
			})
			appendAcceptLine({
				lotFolder: lot.lotFolder,
				line: {
					kind: 'accept',
					package: '',
					case: LABEL_A,
					caseHash: caseHashOfBody({ name: CASE_A.name, body: BODY_C }),
					fileHash: 'f'.repeat(64),
					evidence: 'person',
					reason: CARRY_REASON,
					at: '2026-12-20T00:00:00.000Z',
					by: 'person-a',
				},
			})
			await reviseInStation({
				root,
				lot,
				entries: [{ case: LABEL_C, reason: REVISION_REASON }],
			})

			const read = carriedReadOf({
				root,
				lotFolder: lot.lotFolder,
				ledger: redsOf([{ testCase: CASE_C, caseHash: 'c1' }]),
			})

			expect(read).toEqual([
				{
					case: LABEL_C,
					reason: CARRY_REASON,
					carriedFrom: LABEL_A,
					unverified: UNVERIFIED_WHY.retiredRevised,
					unverifiedKind: 'retired',
				},
			])
		},
	)
})

describe('readAcceptances, carried accepts, more shapes', () => {
	it('an accept carried A->C while C holds a red a move carried to it (flag moved) → unverified: has a red receipt', () => {
		const { root, lotFolder } = acceptedSourceOf()

		const read = carriedReadOf({
			root,
			lotFolder,
			ledger: redsOf([{ testCase: CASE_C, caseHash: 'c1', flags: ['moved'] }]),
		})

		expect(read).toEqual([
			{
				case: LABEL_C,
				reason: CARRY_REASON,
				carriedFrom: LABEL_A,
				unverified: expect.stringContaining('has a red receipt'),
				unverifiedKind: 'no-evidence',
			},
		])
	})

	it('an unsuffixed accept of A, C running in projects unit and node → one carried entry under the unsuffixed label, never one per project', () => {
		const { root, lotFolder } = acceptedSourceOf()
		const targets = ['unit', 'node'].map((project) => ({ ...CASE_C, project }))

		const read = readAcceptances({
			root,
			lotFolder,
			current: new Map(
				targets.map((testCase) => [
					caseLabel(testCase),
					{ testCase, current: { caseHash: BODY_AT_C.caseHash } },
				]),
			),
			ledger: ledgerOf([]),
			moves: [MOVE_A_TO_C],
			bodyOf: (testCase) => (testCase.file === CASE_C.file ? BODY_C : undefined),
			inChange: targets,
		})

		expect('failure' in read ? read : read.map((entry) => entry.case)).toEqual([LABEL_C])
	})
})

const HASH = 'h1'
const SPLIT_A: TestCaseId = { file: 'src/a.test.ts', name: 'D > one', project: '' }
const SPLIT_Y: TestCaseId = { file: 'src/y.test.ts', name: 'D > why', project: '' }
const SPLIT_B: TestCaseId = { file: 'src/b.test.ts', name: 'D > two', project: '' }
const SPLIT_C: TestCaseId = { file: 'src/c.test.ts', name: 'D > three', project: '' }

/** A case the run reported as passed, at `caseHash`. */
function ranOf(params: { testCase: TestCaseId; caseHash: string }): RunCase {
	return {
		...params.testCase,
		state: 'passed',
		caseHash: params.caseHash,
		body: '',
		ofChange: true,
		ofBase: false,
	}
}

describe('unaccountedRedsOf, a split case', () => {
	it('entries A->B, A->C and Y->B, reds of A and Y, C carries the red of A, B carries nothing → the red of Y is owed (left-file), never retired through A->B', () => {
		const files: GreenBooksFile[] = ['a', 'y', 'b', 'c'].map((name) => ({
			file: `src/${name}.test.ts`,
			testFileHash: HASH,
			movedFile: false,
		}))
		const cases = [
			ranOf({ testCase: { file: 'src/a.test.ts', name: 'D > keep', project: '' }, caseHash: 'k1' }),
			ranOf({ testCase: { file: 'src/y.test.ts', name: 'D > keep', project: '' }, caseHash: 'k2' }),
			ranOf({ testCase: SPLIT_B, caseHash: 'b1' }),
			ranOf({ testCase: SPLIT_C, caseHash: 'c1' }),
		]

		const unaccounted = unaccountedRedsOf({
			ledger: redsOf([
				{ testCase: SPLIT_A, caseHash: 'c1' },
				{ testCase: SPLIT_Y, caseHash: 'c2' },
				{ testCase: SPLIT_C, caseHash: 'c1', flags: ['moved'] },
			]),
			root: SCRATCH_ROOT,
			base: SCRATCH_BASE,
			files,
			targets: { cases: [], files: [], named: [] },
			cases,
			accounted: new Set(cases.map((testCase) => caseLabel(testCase))),
			moves: [
				{ from: caseLabel(SPLIT_A), to: caseLabel(SPLIT_B), reason: 'split' },
				{ from: caseLabel(SPLIT_A), to: caseLabel(SPLIT_C), reason: 'split' },
				{ from: caseLabel(SPLIT_Y), to: caseLabel(SPLIT_B), reason: 'split' },
			],
			acceptances: [],
			revisions: [],
			retired: [],
			projectsRunning: () => undefined,
		})

		expect(unaccounted.map(({ testCase, reason }) => [caseLabel(testCase), reason])).toEqual([
			[caseLabel(SPLIT_Y), 'left-file'],
		])
	})
})
