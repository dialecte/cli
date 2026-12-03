/**
 * The one evidence reader of an accept: `acceptEvidenceOf` takes the first match of a
 * red receipt in the worktree's ledger (none: the case can be proven), a round red recorded in the store at the case's
 * hash (`round-<k>`), its last refusal at that hash passing on the lot base (`base`), a person accept at that hash
 * (`person <who>`); else none. Evidence of another version of the case is none. The round red itself is found by
 * `lot accept` among the repository's worktrees: a throwaway holding snapshot round k's tree now, with a red of the case
 * at its current hash taken on the production it holds now; a throwaway at the base, at another tree, whose red is of
 * another case version, or whose red was taken on production broken then restored is no evidence.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, symlinkSync, unlinkSync } from 'node:fs'
import { basename, join } from 'node:path'

import { rebuiltLot, tddIn } from '../../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../../test/carry-workspace.constants.ts'
import { lotCommand } from '../../../test/lot-command.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import {
	SYNC_SKILLS_FOLDER,
	SYNCED_SKILL,
	SYNCED_SKILL_FILE,
	UNLISTED_SKILL_FILE,
} from '../../../test/sync-outputs-workspace.constants.ts'
import { writeManifest } from '../../../test/sync-outputs-workspace.ts'
import {
	HELPER_SCENARIO_TIMEOUT,
	LOT_TDD_SCENARIO_TIMEOUT,
} from '../../../test/test-timing.constants.ts'
import { runLot } from '../../commands/lot.ts'
import { runRecordVerb } from '../../commands/record.ts'
import { LOT_FILE } from '../worktree/worktree.constants.ts'
import { acceptEvidenceOf } from './accept-evidence.ts'
import { readLedger } from './tdd-files.ts'
import { PASSES_ON_BASE_TOO } from './tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../../test/carry-tdd-workspace.types.ts'
import type { AcceptCurrent, AcceptEvidence, AcceptStoreLine } from './accept-evidence.types.ts'
import type { ReceiptFlag, TddLedger, TddReceipt, TestCaseId } from './tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The store file `lot accept` appends its evidence to. */
const ACCEPTS_FILE = 'accepts.jsonl'

/** The sha256 of a file's bytes, as a store line's `fileHash` records it. */
function sha256Of(path: string): string {
	return createHash('sha256').update(readFileSync(path)).digest('hex')
}

const FILE = 'src/dataflow/add.test.ts'
const TEST_CASE: TestCaseId = { file: FILE, name: 'add > one plus two → three', project: '' }
const LABEL = `${FILE}::add > one plus two → three`
const NOW_HASH = 'a'.repeat(64)
const OTHER_HASH = 'b'.repeat(64)
const FILE_HASH = 'c'.repeat(64)
const EDITED_FILE_HASH = 'd'.repeat(64)
const PRODUCTION_HASH = 'e'.repeat(64)
const RED_AT = '2026-11-20T10:00:00.000Z'
const REFUSED_AT = '2026-11-21T10:00:00.000Z'
const LATER_AT = '2026-11-22T10:00:00.000Z'
const GREEN_REFUSED_AT = '2026-11-22T12:00:00.000Z'
const ACCEPT_AT = '2026-11-23T10:00:00.000Z'
const BASE_VERDICT = 'it ran green and passes on the lot base: existing behaviour'
const AFTER_CODE_VERDICT = 'it ran green and fails on the lot base: written after the code'
const GREEN_REFUSAL = 'no red receipt: the test station runs tdd red first'
const PERSON = 'person-a'

/** A receipt of the case of `kind` at `caseHash`. */
function receiptOf(params: {
	kind: TddReceipt['kind']
	caseHash: string
	at: string
	reason?: string
	flags?: ReceiptFlag[]
	onLotBase?: true
}): TddReceipt {
	return {
		...TEST_CASE,
		kind: params.kind,
		testFileHash: FILE_HASH,
		caseHash: params.caseHash,
		productionHash: PRODUCTION_HASH,
		at: params.at,
		...(params.reason !== undefined && { reason: params.reason }),
		...(params.flags && { flags: params.flags }),
		...(params.onLotBase && { onLotBase: true as const }),
		...(params.kind === 'red' && { message: 'expected 3, got 0' }),
	}
}

function ledgerOf(receipts: TddReceipt[]): TddLedger {
	return { version: 3, entries: receipts }
}

/** An accept line of the store for the case at `caseHash` and `fileHash`. */
function acceptLineOf(params: {
	evidence: 'base' | 'person' | `round-${number}`
	caseHash: string
	fileHash?: string
}): AcceptStoreLine {
	return {
		kind: 'accept',
		package: '',
		case: LABEL,
		caseHash: params.caseHash,
		fileHash: params.fileHash ?? FILE_HASH,
		evidence: params.evidence,
		reason: 'a reason',
		at: ACCEPT_AT,
		...(params.evidence === 'person' && { by: PERSON }),
		...(params.evidence.startsWith('round-') && {
			red: { at: RED_AT, productionHash: PRODUCTION_HASH, base: 'f'.repeat(40) },
		}),
	}
}

const RED_NOW = receiptOf({ kind: 'red', caseHash: NOW_HASH, at: RED_AT })
const RED_OTHER = receiptOf({ kind: 'red', caseHash: OTHER_HASH, at: RED_AT })
const BASE_NOW = receiptOf({
	kind: 'refused',
	caseHash: NOW_HASH,
	at: REFUSED_AT,
	reason: BASE_VERDICT,
	onLotBase: true,
})
const BASE_OTHER = receiptOf({
	kind: 'refused',
	caseHash: OTHER_HASH,
	at: REFUSED_AT,
	reason: BASE_VERDICT,
	onLotBase: true,
})
/** The refusal of a revised case that passes on the base's production too: the same fact as `BASE_VERDICT`. */
const BASE_TOO_NOW = receiptOf({
	kind: 'refused',
	caseHash: NOW_HASH,
	at: REFUSED_AT,
	reason: PASSES_ON_BASE_TOO,
	onLotBase: true,
})
const AFTER_CODE_LATER = receiptOf({
	kind: 'refused',
	caseHash: NOW_HASH,
	at: LATER_AT,
	reason: AFTER_CODE_VERDICT,
	onLotBase: true,
})
/** A refusal of a `tdd green` after the base pass: no lot-base mark. */
const GREEN_REFUSED_LATER = receiptOf({
	kind: 'refused',
	caseHash: NOW_HASH,
	at: LATER_AT,
	reason: GREEN_REFUSAL,
})
/** A refusal of a `tdd green` after a written-after-code verdict: no lot-base mark. */
const AFTER_CODE_THEN_GREEN_REFUSED = receiptOf({
	kind: 'refused',
	caseHash: NOW_HASH,
	at: GREEN_REFUSED_AT,
	reason: GREEN_REFUSAL,
})
/** A base-pass refusal written before the mark existed: no lot-base mark. */
const BASE_UNMARKED = receiptOf({
	kind: 'refused',
	caseHash: NOW_HASH,
	at: REFUSED_AT,
	reason: BASE_VERDICT,
})
const ROUND_NOW = acceptLineOf({ evidence: 'round-1', caseHash: NOW_HASH })
const ROUND_OTHER = acceptLineOf({ evidence: 'round-1', caseHash: OTHER_HASH })
const PERSON_NOW = acceptLineOf({ evidence: 'person', caseHash: NOW_HASH })
const PERSON_OTHER = acceptLineOf({ evidence: 'person', caseHash: OTHER_HASH })

/** A pattern of the text: `parts` in order, anything between them, nothing before the first or after the last. */
function inOrder(...parts: string[]): RegExp {
	const escaped = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
	return new RegExp(`^${escaped.join('.*')}$`, 's')
}

/** The none of row 1: the case has a red receipt of `at`, so it can be proven. */
function hasRed(at: string): AcceptEvidence {
	return {
		none: expect.stringMatching(
			inOrder(
				`${LABEL} has a red receipt of ${at}: it can be proven; an edited test goes back to the test station (lot station `,
				' start test-writer, lot revised, tdd red)',
			),
		),
	}
}

/** The none of row 5 after a refusal: the refusal, its time, and what an accept records. */
function lastRefusal(params: { reason: string; at: string }): AcceptEvidence {
	return {
		none: expect.stringMatching(
			inOrder(`${LABEL}: `, params.reason, params.at, '; an accept records what tdd saw'),
		),
	}
}

/** The none of a file-hash reader when no store line of the case stands at the file's bytes now. */
const FILE_CHANGED = {
	none: `${LABEL}: its test file changed since its evidence; tdd red or tdd green confirms it`,
}

const NO_RUN = { none: `${LABEL}: no tdd red run at this version; run tdd red first` }

type ReaderRow = {
	row: string
	receipts: TddReceipt[]
	lines: AcceptStoreLine[]
	current?: AcceptCurrent
	answer: AcceptEvidence
}

const READER_ROWS: ReaderRow[] = [
	{
		row: '1: a red receipt at the case hash now, flagged rollback (still a red: the raw red check stays) → refused',
		receipts: [receiptOf({ kind: 'red', caseHash: NOW_HASH, at: RED_AT, flags: ['rollback'] })],
		lines: [],
		answer: hasRed(RED_AT),
	},
	{
		row: '1: a red receipt at the case hash now',
		receipts: [RED_NOW],
		lines: [],
		answer: hasRed(RED_AT),
	},
	{
		row: '1: a red receipt of another version of the case (any caseHash counts)',
		receipts: [RED_OTHER],
		lines: [],
		answer: hasRed(RED_AT),
	},
	{
		row: '1 before 2, 3, 4: a red receipt beside a round line, a base refusal and a person line',
		receipts: [RED_NOW, BASE_NOW],
		lines: [ROUND_NOW, PERSON_NOW],
		answer: hasRed(RED_AT),
	},
	{
		row: '2: a round red in the store at the case hash',
		receipts: [],
		lines: [ROUND_NOW],
		answer: { evidence: 'round-1' },
	},
	{
		row: '2 before 3 and 4: a round line beside a base refusal and a person line',
		receipts: [BASE_NOW],
		lines: [PERSON_NOW, ROUND_NOW],
		answer: { evidence: 'round-1' },
	},
	{
		row: '2: a round red of another version of the case → none',
		receipts: [],
		lines: [ROUND_OTHER],
		answer: NO_RUN,
	},
	{
		row: '3: the last lot-base verdict at the case hash is a pass',
		receipts: [BASE_NOW],
		lines: [],
		answer: { evidence: 'base' },
	},
	{
		row: '3 before 4: a base refusal beside a person line',
		receipts: [BASE_NOW],
		lines: [PERSON_NOW],
		answer: { evidence: 'base' },
	},
	{
		row: '3: a base refusal of another version of the case → none',
		receipts: [BASE_OTHER],
		lines: [],
		answer: NO_RUN,
	},
	{
		row: '3: the last lot-base verdict at the case hash is a revised case passing on the base too',
		receipts: [BASE_TOO_NOW],
		lines: [],
		answer: { evidence: 'base' },
	},
	{
		row: '3: a base refusal followed by a later refusal written after the code → not base',
		receipts: [BASE_NOW, AFTER_CODE_LATER],
		lines: [],
		answer: lastRefusal({ reason: AFTER_CODE_VERDICT, at: LATER_AT }),
	},
	{
		row: '3: a base pass followed by a later unmarked refusal of tdd green at the same case hash → base',
		receipts: [BASE_NOW, GREEN_REFUSED_LATER],
		lines: [],
		answer: { evidence: 'base' },
	},
	{
		row: '5: a written-after-code verdict, then a later unmarked tdd green refusal → the green refusal named',
		receipts: [AFTER_CODE_LATER, AFTER_CODE_THEN_GREEN_REFUSED],
		lines: [],
		answer: lastRefusal({ reason: GREEN_REFUSAL, at: GREEN_REFUSED_AT }),
	},
	{
		row: '5: an unmarked refusal whose reason is the lot-base pass verdict → the last refusal, not base',
		receipts: [BASE_UNMARKED],
		lines: [],
		answer: lastRefusal({ reason: BASE_VERDICT, at: REFUSED_AT }),
	},
	{
		row: '4: a person accept at the case hash',
		receipts: [],
		lines: [PERSON_NOW],
		answer: { evidence: `person ${PERSON}` },
	},
	{
		row: '4: a person accept of another version of the case → none',
		receipts: [],
		lines: [PERSON_OTHER],
		answer: NO_RUN,
	},
	{
		row: '5: nothing at all',
		receipts: [],
		lines: [],
		answer: NO_RUN,
	},
	{
		row: '5: its last refusal written after the code → the refusal and its time',
		receipts: [AFTER_CODE_LATER],
		lines: [],
		answer: lastRefusal({ reason: AFTER_CODE_VERDICT, at: LATER_AT }),
	},
	{
		row: 'file hash: a person line of the file bytes now',
		receipts: [],
		lines: [PERSON_NOW],
		current: { fileHash: FILE_HASH },
		answer: { evidence: `person ${PERSON}` },
	},
	{
		row: 'file hash: a person line of other file bytes → none',
		receipts: [],
		lines: [PERSON_NOW],
		current: { fileHash: EDITED_FILE_HASH },
		answer: FILE_CHANGED,
	},
	{
		row: 'file hash: a person line, then a confirmed line of the bytes now → person',
		receipts: [],
		lines: [
			PERSON_NOW,
			{
				kind: 'confirmed',
				package: '',
				case: LABEL,
				caseHash: NOW_HASH,
				fileHash: EDITED_FILE_HASH,
				at: LATER_AT,
			},
		],
		current: { fileHash: EDITED_FILE_HASH },
		answer: { evidence: `person ${PERSON}` },
	},
	{
		row: 'file hash: a round line of the bytes now',
		receipts: [],
		lines: [acceptLineOf({ evidence: 'round-2', caseHash: NOW_HASH })],
		current: { fileHash: FILE_HASH },
		answer: { evidence: 'round-2' },
	},
	{
		row: 'file hash: a base line and the base refusal at its case hash',
		receipts: [BASE_NOW],
		lines: [acceptLineOf({ evidence: 'base', caseHash: NOW_HASH })],
		current: { fileHash: FILE_HASH },
		answer: { evidence: 'base' },
	},
	{
		row: 'file hash: a red receipt beside a person line of the bytes now → row 1',
		receipts: [RED_NOW],
		lines: [PERSON_NOW],
		current: { fileHash: FILE_HASH },
		answer: hasRed(RED_AT),
	},
	{
		row: '1: a carried red receipt counts as a red',
		receipts: [{ ...RED_NOW, flags: ['carried'], carriedFrom: { lot: '0001-source', at: RED_AT } }],
		lines: [PERSON_NOW],
		answer: hasRed(RED_AT),
	},
	{
		row: 'a person line then its removed line → none',
		receipts: [],
		lines: [PERSON_NOW, { kind: 'removed', package: '', case: LABEL, at: LATER_AT }],
		answer: NO_RUN,
	},
	{
		row: 'a round line then its removed line → none',
		receipts: [],
		lines: [ROUND_NOW, { kind: 'removed', package: '', case: LABEL, at: LATER_AT }],
		answer: NO_RUN,
	},
	{
		row: 'case hash: a person line written at other file bytes still counts (only the case hash is compared)',
		receipts: [],
		lines: [acceptLineOf({ evidence: 'person', caseHash: NOW_HASH, fileHash: EDITED_FILE_HASH })],
		answer: { evidence: `person ${PERSON}` },
	},
	...(['person', 'round-1'] as const).map((evidence): ReaderRow => ({
		row: `file hash: a ${evidence} line, then a confirmed line at another case hash (the bytes now) → no revival`,
		receipts: [],
		lines: [
			acceptLineOf({ evidence, caseHash: NOW_HASH }),
			{
				kind: 'confirmed',
				package: '',
				case: LABEL,
				caseHash: OTHER_HASH,
				fileHash: EDITED_FILE_HASH,
				at: LATER_AT,
			},
		],
		current: { fileHash: EDITED_FILE_HASH },
		answer: FILE_CHANGED,
	})),
]

describe('acceptEvidenceOf - the rows in their order', () => {
	for (const { row, receipts, lines, current, answer } of READER_ROWS)
		it(row, () => {
			expect(
				acceptEvidenceOf({
					testCase: TEST_CASE,
					current: current ?? { caseHash: NOW_HASH },
					ledger: ledgerOf(receipts),
					storeLines: lines,
				}),
			).toEqual(answer)
		})
})

describe("acceptEvidenceOf - a revised case's base-too refusal is base evidence of its own version only", () => {
	it('the refusal at the case hash now, read at that hash, at another hash and through a base line at the file bytes now → base, none, base', () => {
		const ledger = ledgerOf([BASE_TOO_NOW])

		expect([
			acceptEvidenceOf({
				testCase: TEST_CASE,
				current: { caseHash: NOW_HASH },
				ledger,
				storeLines: [],
			}),
			acceptEvidenceOf({
				testCase: TEST_CASE,
				current: { caseHash: OTHER_HASH },
				ledger,
				storeLines: [],
			}),
			acceptEvidenceOf({
				testCase: TEST_CASE,
				current: { fileHash: FILE_HASH },
				ledger,
				storeLines: [acceptLineOf({ evidence: 'base', caseHash: NOW_HASH })],
			}),
		]).toEqual([{ evidence: 'base' }, NO_RUN, { evidence: 'base' }])
	})
})

// --- the round red, found by `lot accept` among the repository's worktrees ---

const PRODUCTION = 'src/dataflow/add.ts'
/** The code of the base: wrong for a negative left operand. */
const BUGGY =
	'export function add(left: number, right: number): number {\n\treturn Math.abs(left) + right\n}\n'
/** Round 1's code: the same bug, other bytes. */
const ROUND_ONE = `${BUGGY}// round 1\n`
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const SUM_CALL = "\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })"
const NEGATIVE = `${FILE}::add > minus one plus two → one`

/** The test file with the sum case and the negative case written as `negative`. */
function testWith(negative: string): string {
	return [
		"import { add } from './add.ts'",
		"import { afterEach, describe, expect, it, vi } from 'vitest'",
		"describe('add', () => {",
		SUM_CALL,
		`\tit('minus one plus two → one', () => { ${negative} })`,
		'})',
		'',
	].join('\n')
}

const BASE_TEST = [
	"import { add } from './add.ts'",
	"import { afterEach, describe, expect, it, vi } from 'vitest'",
	"describe('add', () => {",
	SUM_CALL,
	'})',
	'',
].join('\n')
const NEGATIVE_TEST = testWith('expect(add(-1, 2)).toBe(1)')
const OTHER_NEGATIVE_TEST = testWith('expect(add(-1, 2)).toEqual(1)')
const ROUND_REASON = 'the review found negatives wrong at round 1'
/** The synced skill's file as the sync wrote it. */
const SYNCED_SKILL_TEXT = '# synced\n'

/** A production file of the base that round 1 may delete. */
const OLD_PRODUCTION = 'src/dataflow/old.ts'
const OLD = 'export const old = 1\n'

/**
 * A real lot whose base holds the buggy code and the sum case, whose round 1 snapshot holds `ROUND_ONE`, and whose
 * worktree now holds the fix and the negative case (passing there).
 */
async function lotAfterRoundOne(
	params: { deleting?: boolean; synced?: boolean; syncedSkillTracked?: boolean } = {},
): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: { [PRODUCTION]: BUGGY, [FILE]: BASE_TEST, [OLD_PRODUCTION]: OLD },
		source: { canned: true },
		rebuilt: { [PRODUCTION]: ROUND_ONE },
		from: false,
	})
	// round 1 deletes a production file of the base: the snapshot's round-1.deleted names it
	if (params.deleting) unlinkSync(join(lot.worktree, OLD_PRODUCTION))
	// a skills sync manifest committed on the lot's branch before the snapshot: round 1's tree holds it (and the listed
	// skill's file, tracked from then on, when asked)
	if (params.synced)
		commitSyncManifest({ worktree: lot.worktree, skillTracked: params.syncedSkillTracked ?? false })
	runRecordVerb({
		verb: 'snapshot',
		cwd: lot.worktree,
		argv: [lot.lotFolder, '--round', '1'],
		now: TDD_NOW,
	})
	writeFiles({ root: lot.worktree, files: { [PRODUCTION]: DONE, [FILE]: NEGATIVE_TEST } })
	return lot
}

/** A manifest of the first host skills folder listing the synced skill (with its file when `skillTracked`), committed in `worktree`. */
function commitSyncManifest(params: { worktree: string; skillTracked: boolean }): void {
	const { worktree } = params
	writeManifest({ root: worktree, folder: SYNC_SKILLS_FOLDER, installed: [SYNCED_SKILL] })
	if (params.skillTracked)
		writeFiles({ root: worktree, files: { [SYNCED_SKILL_FILE]: SYNCED_SKILL_TEXT } })
	git({ root: worktree, args: ['add', '--', SYNC_SKILLS_FOLDER] })
	git({
		root: worktree,
		args: ['commit', '-q', '--no-verify', '-m', 'chore: a skills sync manifest'],
	})
}

/** The throwaway `lot delta <lot> --round 2 --worktree` makes (round 1's tree), with vitest reachable. */
function deltaThrowaway(lot: RebuiltLot): string {
	const result = runLot({
		cwd: lot.worktree,
		argv: ['delta', basename(lot.lotFolder), '--round', '2', '--worktree', '--json'],
		now: TDD_NOW,
	})
	const path = (JSON.parse(result.output) as { throwaway: { path: string } }).throwaway.path
	return reachVitest({ lot, throwaway: realpathSync(path) })
}

/** A throwaway on the round branch form (`<lot branch>-round-1`) but made at the lot base: not round 1's tree. */
function throwawayAtBase(lot: RebuiltLot): string {
	const branch = git({ root: lot.worktree, args: ['rev-parse', '--abbrev-ref', 'HEAD'] }).trim()
	const base = git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	const path = `${lot.worktree}-round-1`
	git({
		root: lot.start.repository,
		args: ['worktree', 'add', '-q', '-b', `${branch}-round-1`, path, base],
	})
	return reachVitest({ lot, throwaway: path })
}

/** The throwaway reaches the vitest the lot's worktree reaches: its `node_modules` linked there when it has none. */
function reachVitest(params: { lot: RebuiltLot; throwaway: string }): string {
	if (!existsSync(join(params.throwaway, 'node_modules', 'vitest')))
		symlinkSync(join(params.lot.worktree, 'node_modules'), join(params.throwaway, 'node_modules'))
	return params.throwaway
}

/** The red receipt of the negative case in a worktree's ledger. */
function negativeRedOf(worktree: string): TddReceipt | undefined {
	const ledger = readLedger(worktree)
	if ('failure' in ledger) return undefined
	return ledger.entries.find(
		(entry): entry is TddReceipt =>
			entry.kind === 'red' && `${entry.file}::${entry.name}` === NEGATIVE,
	)
}

/** The lines of the lot store's `accepts.jsonl`, parsed; none when absent. */
function acceptLinesOf(lotFolder: string): Array<Record<string, unknown>> {
	const path = join(lotFolder, ACCEPTS_FILE)
	if (!existsSync(path)) return []
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/** The `accept` list of the worktree's `lot.json`; undefined when there is none. */
function acceptsOf(worktree: string): unknown {
	const path = join(worktree, LOT_FILE)
	return existsSync(path)
		? (JSON.parse(readFileSync(path, 'utf8')) as { accept?: unknown }).accept
		: undefined
}

/**
 * The reds of the negative case at its current case hash (the one of its newest red, taken last) in a worktree's
 * ledger, oldest first: the reds of the case's other versions are left out, as the round red reader leaves them.
 */
function negativeRedsOf(worktree: string): TddReceipt[] {
	const ledger = readLedger(worktree)
	if ('failure' in ledger) return []
	const reds = ledger.entries.filter(
		(entry): entry is TddReceipt =>
			entry.kind === 'red' && `${entry.file}::${entry.name}` === NEGATIVE,
	)
	const current = reds.at(-1)?.caseHash
	return reds.filter((red) => red.caseHash === current)
}

/**
 * In a delta throwaway holding round 1's tree: a red of the negative case at round 1's production (when
 * `earlierRed`, the case at its current hash), a red of the case at another hash on another production content, then
 * production back at round 1's content and the case at its current hash: that red is flagged `rollback`.
 */
async function throwawayWithFlaggedRed(params: {
	lot: RebuiltLot
	earlierRed: boolean
}): Promise<string> {
	const { lot } = params
	const throwaway = deltaThrowaway(lot)
	writeFiles({
		root: throwaway,
		files: { [FILE]: params.earlierRed ? NEGATIVE_TEST : OTHER_NEGATIVE_TEST },
	})
	await tddIn({ cwd: throwaway, argv: ['red'], now: new Date('2026-11-24T10:00:00.000Z') })
	writeFiles({
		root: throwaway,
		files: { [FILE]: OTHER_NEGATIVE_TEST, [PRODUCTION]: `${ROUND_ONE}// another content\n` },
	})
	await tddIn({ cwd: throwaway, argv: ['red'], now: new Date('2026-11-24T10:01:00.000Z') })
	writeFiles({ root: throwaway, files: { [FILE]: NEGATIVE_TEST, [PRODUCTION]: ROUND_ONE } })
	await tddIn({ cwd: throwaway, argv: ['red'], now: new Date('2026-11-24T10:02:00.000Z') })
	return throwaway
}

/** `lot accept <negative case> <reason>` from the lot's worktree. */
function acceptNegative(lot: RebuiltLot) {
	return lotCommand({ cwd: lot.worktree, argv: ['accept', NEGATIVE, ROUND_REASON], now: TDD_NOW })
}

describe('lot accept and a round red (row 2)', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it('a delta throwaway holding the first snapshot round now, the case red there at its current hash → written: the entry prefixed with the round red, its store line', async () => {
		const lot = await lotAfterRoundOne()
		const throwaway = deltaThrowaway(lot)
		writeFiles({ root: throwaway, files: { [FILE]: NEGATIVE_TEST } })
		await tddIn({ cwd: throwaway, argv: ['red'] })
		const red = negativeRedOf(throwaway)

		const result = await acceptNegative(lot)

		expect({
			redTaken: red !== undefined,
			exitCode: result.exitCode,
			accepts: acceptsOf(lot.worktree),
			store: acceptLinesOf(lot.lotFolder),
		}).toEqual({
			redTaken: true,
			exitCode: 0,
			accepts: [{ case: NEGATIVE, reason: `red on round-1 (${red?.at}): ${ROUND_REASON}` }],
			store: [
				expect.objectContaining({
					case: NEGATIVE,
					caseHash: red?.caseHash,
					fileHash: sha256Of(join(lot.worktree, FILE)),
					evidence: 'round-1',
					package: '',
					red: {
						at: red?.at,
						productionHash: red?.productionHash,
						base: lot.start.workspace.commit,
					},
				}),
			],
		})
	})

	it('a delta throwaway whose only red of the case at its current hash is flagged rollback → no evidence: exit 2 with the reader line, nothing written', async () => {
		const lot = await lotAfterRoundOne()
		const throwaway = await throwawayWithFlaggedRed({ lot, earlierRed: false })
		const reds = negativeRedsOf(throwaway)

		const result = await acceptNegative(lot)

		expect({
			reds: reds.map((red) => red.flags ?? []),
			exitCode: result.exitCode,
			line: result.output.includes(
				`${NEGATIVE}: no tdd red run at this version; run tdd red first`,
			),
			accepts: acceptsOf(lot.worktree),
			store: acceptLinesOf(lot.lotFolder),
		}).toEqual({
			reds: [['rollback']],
			exitCode: 2,
			line: true,
			accepts: undefined,
			store: [],
		})
	})

	it('a delta throwaway with an unflagged red at the production now, then a red flagged rollback after it → written: the round red and its store line carry the earlier red’s time', async () => {
		const lot = await lotAfterRoundOne()
		const throwaway = await throwawayWithFlaggedRed({ lot, earlierRed: true })
		const [unflagged, flagged] = negativeRedsOf(throwaway)

		const result = await acceptNegative(lot)

		expect({
			flags: [unflagged?.flags ?? [], flagged?.flags ?? []],
			exitCode: result.exitCode,
			accepts: acceptsOf(lot.worktree),
			store: acceptLinesOf(lot.lotFolder).map((line) => line.red),
		}).toEqual({
			flags: [[], ['rollback']],
			exitCode: 0,
			accepts: [{ case: NEGATIVE, reason: `red on round-1 (${unflagged?.at}): ${ROUND_REASON}` }],
			store: [
				{
					at: unflagged?.at,
					productionHash: unflagged?.productionHash,
					base: lot.start.workspace.commit,
				},
			],
		})
	})

	it.each([
		{
			row: 'a throwaway at the lot base (not round 1’s tree)',
			prepare: async (lot: RebuiltLot) => {
				const throwaway = throwawayAtBase(lot)
				writeFiles({ root: throwaway, files: { [FILE]: NEGATIVE_TEST } })
				await tddIn({ cwd: throwaway, argv: ['red'] })
				return throwaway
			},
		},
		{
			row: 'a delta throwaway whose production was edited (another tree)',
			prepare: async (lot: RebuiltLot) => {
				const throwaway = deltaThrowaway(lot)
				writeFiles({
					root: throwaway,
					files: { [FILE]: NEGATIVE_TEST, [PRODUCTION]: `${ROUND_ONE}// edited\n` },
				})
				await tddIn({ cwd: throwaway, argv: ['red'] })
				return throwaway
			},
		},
		{
			row: 'a delta throwaway with an extra changed production path (not exactly round 1’s files)',
			prepare: async (lot: RebuiltLot) => {
				const throwaway = deltaThrowaway(lot)
				writeFiles({
					root: throwaway,
					files: { [FILE]: NEGATIVE_TEST, 'src/dataflow/extra.ts': 'export const extra = 1\n' },
				})
				await tddIn({ cwd: throwaway, argv: ['red'] })
				return throwaway
			},
		},
		{
			row: 'a delta throwaway whose HEAD moved off round-1.base',
			prepare: async (lot: RebuiltLot) => {
				const throwaway = deltaThrowaway(lot)
				git({
					root: throwaway,
					args: ['commit', '--allow-empty', '-q', '--no-verify', '-m', 'chore: moved on'],
				})
				writeFiles({ root: throwaway, files: { [FILE]: NEGATIVE_TEST } })
				await tddIn({ cwd: throwaway, argv: ['red'] })
				return throwaway
			},
		},
		{
			row: 'a delta throwaway whose red is of another version of the case',
			prepare: async (lot: RebuiltLot) => {
				const throwaway = deltaThrowaway(lot)
				writeFiles({ root: throwaway, files: { [FILE]: OTHER_NEGATIVE_TEST } })
				await tddIn({ cwd: throwaway, argv: ['red'] })
				return throwaway
			},
		},
		{
			row: 'a delta throwaway whose red was taken on production broken, then put back',
			prepare: async (lot: RebuiltLot) => {
				const throwaway = deltaThrowaway(lot)
				writeFiles({ root: throwaway, files: { [FILE]: NEGATIVE_TEST, [PRODUCTION]: STUB } })
				await tddIn({ cwd: throwaway, argv: ['red'] })
				writeFiles({ root: throwaway, files: { [PRODUCTION]: ROUND_ONE } })
				return throwaway
			},
		},
	])('$row → no evidence: exit 2 with the reader line, nothing written', async ({ prepare }) => {
		const lot = await lotAfterRoundOne()
		const throwaway = await prepare(lot)

		const result = await acceptNegative(lot)

		expect({
			redTaken: negativeRedOf(throwaway) !== undefined,
			exitCode: result.exitCode,
			line: result.output.includes(
				`${NEGATIVE}: no tdd red run at this version; run tdd red first`,
			),
			accepts: acceptsOf(lot.worktree),
			store: acceptLinesOf(lot.lotFolder),
		}).toEqual({ redTaken: true, exitCode: 2, line: true, accepts: undefined, store: [] })
	})
})

/**
 * `lot accept` of the negative case after its red in the delta throwaway beside the synced skill's file written there,
 * the file untracked, or (`skillTracked`) committed before the snapshot then edited: whether the red was taken, the
 * accept's exit and the store lines' evidence.
 */
async function acceptBesideSyncedSkillFile(params: { skillTracked: boolean }) {
	const lot = await lotAfterRoundOne({ synced: true, syncedSkillTracked: params.skillTracked })
	const throwaway = deltaThrowaway(lot)
	writeFiles({
		root: throwaway,
		files: { [FILE]: NEGATIVE_TEST, [SYNCED_SKILL_FILE]: `${SYNCED_SKILL_TEXT}edited\n` },
	})
	await tddIn({ cwd: throwaway, argv: ['red'] })

	const result = await acceptNegative(lot)

	return {
		redTaken: negativeRedOf(throwaway) !== undefined,
		exitCode: result.exitCode,
		store: acceptLinesOf(lot.lotFolder).map((line) => line.evidence),
	}
}

describe(
	'lot accept and a round red: an untracked sync output in the throwaway',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		it(
			'an untracked file of a skill the manifest lists, beside the case red there → written: the round red store line; the same file tracked and edited → no evidence: exit 2, nothing written',
			async () => {
				const untracked = await acceptBesideSyncedSkillFile({ skillTracked: false })
				const tracked = await acceptBesideSyncedSkillFile({ skillTracked: true })

				expect({ untracked, tracked }).toEqual({
					untracked: { redTaken: true, exitCode: 0, store: ['round-1'] },
					tracked: { redTaken: true, exitCode: 2, store: [] },
				})
			},
			LOT_TDD_SCENARIO_TIMEOUT,
		)

		it('an untracked file of a skill the manifest does not list, beside the case red there (control) → no evidence: exit 2, nothing written', async () => {
			const lot = await lotAfterRoundOne({ synced: true })
			const throwaway = deltaThrowaway(lot)
			writeFiles({
				root: throwaway,
				files: { [FILE]: NEGATIVE_TEST, [UNLISTED_SKILL_FILE]: '# mine\n' },
			})
			await tddIn({ cwd: throwaway, argv: ['red'] })

			const result = await acceptNegative(lot)

			expect({
				redTaken: negativeRedOf(throwaway) !== undefined,
				exitCode: result.exitCode,
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual({ redTaken: true, exitCode: 2, accepts: undefined, store: [] })
		})
	},
)

describe(
	'lot accept and a round red whose round deleted a production file',
	{
		timeout: HELPER_SCENARIO_TIMEOUT,
	},
	() => {
		it('the delta throwaway without the deleted file, the case red there → written: the round red store line', async () => {
			const lot = await lotAfterRoundOne({ deleting: true })
			const throwaway = deltaThrowaway(lot)
			writeFiles({ root: throwaway, files: { [FILE]: NEGATIVE_TEST } })
			await tddIn({ cwd: throwaway, argv: ['red'] })

			const result = await acceptNegative(lot)

			expect({
				deletedThere: existsSync(join(throwaway, OLD_PRODUCTION)),
				redTaken: negativeRedOf(throwaway) !== undefined,
				exitCode: result.exitCode,
				store: acceptLinesOf(lot.lotFolder).map((line) => line.evidence),
			}).toEqual({ deletedThere: false, redTaken: true, exitCode: 0, store: ['round-1'] })
		})

		it('the deleted file restored in the throwaway (a path the snapshot deleted present again) → no evidence: exit 2, nothing written', async () => {
			const lot = await lotAfterRoundOne({ deleting: true })
			const throwaway = deltaThrowaway(lot)
			writeFiles({ root: throwaway, files: { [FILE]: NEGATIVE_TEST, [OLD_PRODUCTION]: OLD } })
			await tddIn({ cwd: throwaway, argv: ['red'] })

			const result = await acceptNegative(lot)

			expect({
				redTaken: negativeRedOf(throwaway) !== undefined,
				exitCode: result.exitCode,
				line: result.output.includes(
					`${NEGATIVE}: no tdd red run at this version; run tdd red first`,
				),
				accepts: acceptsOf(lot.worktree),
				store: acceptLinesOf(lot.lotFolder),
			}).toEqual({ redTaken: true, exitCode: 2, line: true, accepts: undefined, store: [] })
		})
	},
)
