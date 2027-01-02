/**
 * The retirements a rebuilt lot carries: the start's check reads the source lot folder's file as bytes, `readCarry`
 * reads and checks the copy, and `lotCarryOf` carries no red a person retired.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { CARRY_CANCELED, UNREADABLE_BASE } from '../../../test/carry-workspace.constants.ts'
import { carryLedgerText, writeCarrySource } from '../../../test/carry-workspace.ts'
import { createStartWorkspace } from '../../../test/lot-start-workspace.ts'
import {
	CASE_HASH,
	FILE_HASH,
	LEDGER_ROOT,
	T1,
	T1_CUT,
	T1_GREEN,
	T1_SECOND_RED,
	T2,
	TEST_CASE,
} from '../../../test/outdating-freeze-ledger.constants.ts'
import { freezeOf, receiptOf, retirementOf } from '../../../test/outdating-freeze-ledger.ts'
import { retirementLineOf } from '../../../test/retire-lot.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { CARRY_RETIREMENTS_COPY, OTHER_PACKAGE } from '../../../test/voided-lot.constants.ts'
import { sha256Of } from '../corpus/corpus-lock.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { CARRY_RECORD_FAILURES } from '../tdd/carry-over.constants.ts'
import { lotCarryOf, readCarry } from '../tdd/carry-over.ts'
import { CARRY_LEDGER_COPY_NAME } from './carry-source.constants.ts'
import { checkCarrySource } from './carry-source.ts'
import { RETIREMENTS_FILE } from './retirements.constants.ts'
import { STORE_FILES } from './store.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RetiredRed } from '../tdd/retired-reds.types.ts'
import type { TddFreeze, TddReceipt } from '../tdd/tdd.types.ts'
import type { CarryRecord } from './carry-source.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The retirements the check of a canceled source reads, its lot folder holding `text` when given. */
function checkedRetirementsOf(text: string | undefined): { text?: string; hash?: string } {
	const start = createStartWorkspace()
	const source = writeCarrySource({ start, later: CARRY_CANCELED })
	if (text !== undefined) writeFileSync(join(source.lotFolder, RETIREMENTS_FILE), text)
	const read = checkCarrySource({
		source: { lot: source.lotFolder, state: 'canceled' },
		repository: start.repository,
	})
	if ('refusals' in read) throw new Error(read.refusals.join('\n'))
	const { retirements } = read as { retirements?: CarryRecord }
	return { text: retirements?.bytes.toString('utf8'), hash: retirements?.hash }
}

describe('checkCarrySource and the retirements', { timeout: STORE_CASE_TIMEOUT }, () => {
	it("a source with retirements -> the file's bytes as they stand, a torn line too, and their sha256", () => {
		const text = `${JSON.stringify(retirementLineOf())}\n{ "kind": "ret\n`

		expect(checkedRetirementsOf(text)).toEqual({ text, hash: sha256Of(text) })
	})

	it('a source with no retirements file -> none', () => {
		expect(checkedRetirementsOf(undefined)).toEqual({ text: undefined, hash: undefined })
	})
})

const ROOT_LINE = retirementLineOf()
const OTHER_LINE = { ...retirementLineOf({ through: new Date(T2) }), package: OTHER_PACKAGE }
const COPY_TEXT = `${JSON.stringify(ROOT_LINE)}\nnot a line\n${JSON.stringify(OTHER_LINE)}\n`

/** A line of the file as `readCarry` returns it. */
function retiredOf(line: Record<string, unknown>): Record<string, unknown> {
	const { case: label, redAt, through, reason, by, at } = line
	return { case: label, redAt, through, reason, by, at }
}

/** A lot folder holding a carry record, its ledger copy and, when given, the retirements copy. */
function carryFolderOf(params: { hash?: unknown; copy?: string }): string {
	const lotFolder = temporaryFolder('dialecte-carry-retired-')
	const copies = join(lotFolder, STORE_FILES.carryCopies)
	mkdirSync(copies, { recursive: true })
	const ledger = carryLedgerText({ bases: [UNREADABLE_BASE] })
	writeFileSync(join(copies, CARRY_LEDGER_COPY_NAME), ledger)
	if (params.copy !== undefined) writeFileSync(join(copies, CARRY_RETIREMENTS_COPY), params.copy)
	const record = {
		schema: 1,
		from: '0005-repo-source',
		state: 'canceled',
		at: T1,
		ledger: sha256Of(ledger),
		...(params.hash !== undefined && { retirements: params.hash }),
		receipts: 3,
	}
	writeFileSync(join(lotFolder, STORE_FILES.carry), JSON.stringify(record))
	return lotFolder
}

/** The retirements `readCarry` returns for the package, or its failure. */
function readOf(params: { lotFolder: string; package: string }): unknown {
	const read = readCarry(params)
	if (read === undefined || 'failure' in read) return read
	return (read as { retired?: unknown }).retired ?? []
}

describe('readCarry and the retirements copy', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{ row: "the root package -> its lines, no other package's", of: '', line: ROOT_LINE },
		{ row: 'a package below the root -> its own lines', of: OTHER_PACKAGE, line: OTHER_LINE },
	])('$row', ({ of, line }) => {
		const lotFolder = carryFolderOf({ hash: sha256Of(COPY_TEXT), copy: COPY_TEXT })

		expect(readOf({ lotFolder, package: of })).toEqual([retiredOf(line)])
	})

	it('a record with no hash and no copy, as an older start wrote -> read, no retirement', () => {
		const lotFolder = carryFolderOf({})

		expect(readOf({ lotFolder, package: '' })).toEqual([])
	})

	const COPY_FILE = join(STORE_FILES.carryCopies, CARRY_RETIREMENTS_COPY)

	it.each([
		{
			row: 'a hash with the copy missing',
			folder: { hash: sha256Of(COPY_TEXT) },
			template: CARRY_RECORD_FAILURES.missing,
			file: COPY_FILE,
		},
		{
			row: 'a copy changed since the start',
			folder: { hash: sha256Of(COPY_TEXT), copy: `${COPY_TEXT} ` },
			template: CARRY_RECORD_FAILURES.changed,
			file: COPY_FILE,
		},
		{
			row: 'a copy with no hash in the record',
			folder: { copy: COPY_TEXT },
			template: CARRY_RECORD_FAILURES.unrecorded,
			file: COPY_FILE,
		},
		{
			row: 'a hash that is no string',
			folder: { hash: 3, copy: COPY_TEXT },
			template: CARRY_RECORD_FAILURES.shape,
			file: STORE_FILES.carry,
		},
	])('$row -> the failure naming the file', ({ folder, template, file }) => {
		const lotFolder = carryFolderOf(folder)

		expect(readOf({ lotFolder, package: '' })).toEqual({
			failure: fillMessage({ template, values: { file: join(lotFolder, file) } }),
		})
	})
})

const SOURCE_LOT = '0005-repo-source'
const PRODUCTION_FILE = 'src/sum.ts'
const PRODUCTION_SHA = 'f'.repeat(64)
const RETIRED_REASON = `not carried from ${SOURCE_LOT}: its red was retired by person-a`

const RED = receiptOf({ kind: 'red', at: T1 })
const SECOND_RED = receiptOf({ kind: 'red', at: T1_SECOND_RED })
const PROVEN = [RED, freezeOf({ at: T1, files: {} }), receiptOf({ kind: 'green', at: T1_GREEN })]

/** What `lotCarryOf` answers for the case over the source's entries and its retirements. */
function carriedOf(params: {
	entries: Array<TddReceipt | TddFreeze>
	retired: RetiredRed[]
}): unknown {
	const carry = {
		from: SOURCE_LOT,
		ledger: {
			version: 3 as const,
			entries: params.entries,
			production: {
				['b0'.repeat(20)]: { 'production-hash': { [PRODUCTION_FILE]: PRODUCTION_SHA } },
			},
		},
		acceptances: [],
		revisions: [],
		retired: params.retired,
	}
	return lotCarryOf({
		carry,
		root: LEDGER_ROOT,
		testCase: TEST_CASE,
		conftests: [],
		caseHash: CASE_HASH,
		testFileHash: FILE_HASH,
		dependencies: [],
		hashNow: () => undefined,
		production: {
			hash: 'now',
			base: 'c1'.repeat(20),
			files: { [PRODUCTION_FILE]: PRODUCTION_SHA },
		},
		readBaseBlob: () => undefined,
		isBaseReadable: () => true,
	})
}

describe('lotCarryOf and the retirements of the source', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{ row: 'the cut after the green', entries: PROVEN, through: T1_CUT },
		{ row: 'the cut at the red, its green after it', entries: PROVEN, through: T1 },
		{ row: 'a retired red with no green', entries: PROVEN.slice(0, 2), through: T1 },
	])('$row -> refused: its red was retired', ({ entries, through }) => {
		expect(carriedOf({ entries, retired: [retirementOf(through)] })).toEqual({
			kind: 'refused',
			reason: RETIRED_REASON,
		})
	})

	it.each([
		{
			row: 'a red taken after the cut, then green',
			entries: [...PROVEN, SECOND_RED, receiptOf({ kind: 'green', at: T2 })],
			retired: [retirementOf(T1_CUT)],
			red: SECOND_RED,
		},
		{
			row: 'a retirement of another case',
			entries: PROVEN,
			retired: [{ ...retirementOf(T1_CUT), case: 'src/sum.test.ts::sum > another' }],
			red: RED,
		},
	])('$row -> the red carried', ({ entries, retired, red }) => {
		expect(carriedOf({ entries, retired })).toMatchObject({ kind: 'carry', red })
	})
})
