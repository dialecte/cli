/** Every reader that judges reads a voided receipt as if it were not in the ledger. */
import { join } from 'node:path'

import { createScratchRepository } from '../../../test/scratch-repository.ts'
import { stripPackages } from '../../../test/tdd-ledger-package.ts'
import { baseEvidenceCasesOf } from './base-rejudge.ts'
import { receiptsOf, restsOnRollback } from './counting-receipts.ts'
import { filesMovedBack, rollbackCasesOf } from './production-states.ts'
import * as retiredReds from './retired-reds.ts'
import { guardCasesOf, isGuardAt, wholeStateReturnOf } from './rollback-guard.ts'
import {
	appendEntries,
	provenElsewhereLines,
	readLedger,
	unnamedReceiptsLines,
} from './tdd-files.ts'
import { PASSES_ON_LOT_BASE } from './tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RetiredRed } from './retired-reds.types.ts'
import type { TddEntry, TddLedger, TddReceipt } from './tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The ledger less every voided receipt; the raw ledger where the module has no such reader. */
const { withoutRetired = ({ ledger }) => ledger } = retiredReds as {
	withoutRetired?: (params: { ledger: TddLedger; retired: readonly RetiredRed[] }) => TddLedger
}

const FILE = 'src/a.test.ts'
const caseA = { file: FILE, name: 'a', project: '' }
const caseB = { file: FILE, name: 'b', project: '' }
const T1 = '2026-11-24T09:00:00.000Z'
const T2 = '2026-11-24T10:00:00.000Z'
const T3 = '2026-11-24T11:00:00.000Z'
const HASH = 'h'.repeat(64)

function voided(params: { name: string }): RetiredRed {
	return {
		case: `${FILE}::${params.name}`,
		redAt: T2,
		through: T2,
		reason: 'r',
		by: 'p',
		at: T2,
	}
}

function receipt(fields: Partial<TddReceipt> & { kind: TddReceipt['kind'] }): TddReceipt {
	return {
		...caseA,
		testFileHash: HASH,
		caseHash: HASH,
		productionHash: 'p1',
		at: T1,
		...fields,
	}
}

function ledgerOf(params: {
	entries: TddEntry[]
	production?: TddLedger['production']
}): TddLedger {
	return { version: 3, ...params }
}

const STATES = {
	base: { p1: { 'src/add.ts': 'v1' }, p2: { 'src/add.ts': 'v2' } },
}

const READERS = [
	{
		id: 'the whole state return',
		ledger: ledgerOf({
			entries: [
				receipt({ kind: 'red', productionHash: 'p0' }),
				receipt({ kind: 'green', productionHash: 'p1' }),
			],
		}),
		read: (ledger: TddLedger) =>
			wholeStateReturnOf({
				ledger,
				production: { base: 'base', hash: 'p0', files: { 'src/add.ts': 'v0' } },
			})?.green.at,
		absent: undefined,
		present: T1,
	},
	{
		id: 'the files moved back',
		ledger: ledgerOf({
			entries: [
				receipt({ kind: 'green', productionHash: 'p1' }),
				receipt({ kind: 'green', productionHash: 'p2' }),
			],
			production: STATES,
		}),
		read: (ledger: TddLedger) =>
			filesMovedBack({
				ledger,
				current: { base: 'base', hash: 'p1', files: { 'src/add.ts': 'v1' } },
			}),
		absent: [],
		present: ['src/add.ts'],
	},
	{
		id: 'the guard cases',
		ledger: ledgerOf({ entries: [receipt({ kind: 'green' })] }),
		read: (ledger: TddLedger) =>
			guardCasesOf({ ledger, files: new Set([FILE]), productionHash: 'p2' }).refusing.length,
		absent: 0,
		present: 1,
	},
	{
		id: 'the guard over its dependencies',
		ledger: ledgerOf({
			entries: [
				{ kind: 'freeze', files: { 'src/helper.ts': 'one' }, productionHash: 'p2', at: T1 },
				receipt({ kind: 'green' }),
			],
		}),
		read: (ledger: TddLedger) =>
			isGuardAt({
				ledger,
				guard: { testCase: caseA, caseHash: HASH, greenAt: T1 },
				dependencies: new Map([['src/helper.ts', 'one']]),
				productionHash: 'p2',
			}),
		absent: false,
		present: true,
	},
	{
		id: 'the green cases flagged over files moved back',
		ledger: ledgerOf({ entries: [receipt({ kind: 'green' })] }),
		read: (ledger: TddLedger) =>
			rollbackCasesOf({
				ledger,
				cases: [{ ...caseA, caseHash: HASH }],
				movedBack: ['src/add.ts'],
			}).length,
		absent: 1,
		present: 0,
	},
	{
		id: 'the case resting on a rollback',
		ledger: ledgerOf({ entries: [receipt({ kind: 'red', flags: ['rollback'] })] }),
		read: (ledger: TddLedger) =>
			restsOnRollback({ receipts: receiptsOf({ ledger, testCase: caseA }) }),
		absent: false,
		present: true,
	},
]

describe('a ledger handed to a judging reader', () => {
	it.each(READERS)('the case voided, $id -> as if absent', ({ ledger, read, absent }) => {
		const handed = withoutRetired({ ledger, retired: [voided({ name: 'a' })] })

		expect(read(handed)).toEqual(absent)
	})

	it.each(READERS)('another case voided, $id -> as before', ({ ledger, read, present }) => {
		const handed = withoutRetired({ ledger, retired: [voided({ name: 'b' })] })

		expect(read(handed)).toEqual(present)
	})

	it.each(READERS)('no case voided, $id -> the same ledger', ({ ledger, read, present }) => {
		const handed = withoutRetired({ ledger, retired: [] })

		expect({ handed, read: read(handed) }).toEqual({ handed: ledger, read: present })
	})

	it('receipts up to the cut and after it, freezes and states -> only those up to the cut are gone', () => {
		const freeze: TddEntry = { kind: 'freeze', files: { [FILE]: HASH }, at: T1 }
		const ledger = ledgerOf({
			entries: [
				receipt({ kind: 'red', at: T1 }),
				freeze,
				receipt({ kind: 'green', at: T2 }),
				receipt({ kind: 'red', at: T3 }),
				receipt({ ...caseB, kind: 'red', at: T1 }),
			],
			production: STATES,
		})

		const handed = withoutRetired({ ledger, retired: [voided({ name: 'a' })] })

		expect(handed).toEqual(
			ledgerOf({
				entries: [
					freeze,
					receipt({ kind: 'red', at: T3 }),
					receipt({ ...caseB, kind: 'red', at: T1 }),
				],
				production: STATES,
			}),
		)
	})
})

describe('the base verdicts of a re-judge', () => {
	const refused = receipt({ kind: 'refused', reason: PASSES_ON_LOT_BASE, onLotBase: true })
	const hashes = new Map([['a', { testCase: caseA, caseHash: HASH }]])

	it.each([
		{ id: 'the case voided -> no candidate', retired: [voided({ name: 'a' })], expected: 0 },
		{ id: 'another case voided -> one candidate', retired: [voided({ name: 'b' })], expected: 1 },
		{ id: 'no case voided -> one candidate', retired: [], expected: 1 },
	])('$id', ({ retired, expected }) => {
		const candidates = baseEvidenceCasesOf({
			ledger: ledgerOf({ entries: [refused] }),
			retired,
			hashes,
		})

		expect(candidates).toHaveLength(expected)
	})
})

/** A repository of two packages, each with a test file. */
function twoPackages(): string {
	const files = ['packages/a', 'packages/b'].flatMap((folder) => [
		[`${folder}/package.json`, '{ "name": "demo" }\n'],
		[`${folder}/${FILE}`, "it('a', () => {})\n"],
	])
	const root = createScratchRepository(Object.fromEntries(files))
	return root
}

describe('the lines about receipts', () => {
	it.each([
		{
			id: "the package's own receipt voided -> the other package's line shows",
			retired: [voided({ name: 'a' })],
			expected: 1,
		},
		{ id: 'another case voided -> no line', retired: [voided({ name: 'b' })], expected: 0 },
		{ id: 'no case voided -> no line', retired: [], expected: 0 },
	])('proven elsewhere, $id', ({ retired, expected }) => {
		const root = twoPackages()
		const own = join(root, 'packages/b')
		appendEntries({ root: join(root, 'packages/a'), entries: [receipt({ kind: 'green' })] })
		appendEntries({ root: own, entries: [receipt({ kind: 'red' })] })
		const params = { root: own, cases: [{ ...caseA, caseHash: HASH }], retired }

		const lines = provenElsewhereLines(params)

		expect(lines).toHaveLength(expected)
	})

	it("proven elsewhere, the other package's receipt of a voided label -> its line still shows", () => {
		const root = twoPackages()
		appendEntries({ root: join(root, 'packages/a'), entries: [receipt({ kind: 'green' })] })
		const params = {
			root: join(root, 'packages/b'),
			cases: [{ ...caseA, caseHash: HASH }],
			retired: [voided({ name: 'a' })],
		}

		const lines = provenElsewhereLines(params)

		expect(lines).toHaveLength(1)
	})

	it.each([
		{ id: 'the case voided -> no line', retired: [voided({ name: 'a' })], expected: 0 },
		{ id: 'another case voided -> the line', retired: [voided({ name: 'b' })], expected: 1 },
		{ id: 'no case voided -> the line', retired: [], expected: 1 },
	])('naming no package, $id', ({ retired, expected }) => {
		const root = twoPackages()
		const own = join(root, 'packages/a')
		appendEntries({ root: own, entries: [receipt({ kind: 'red' })] })
		stripPackages(root)
		const ledger = readLedger(own)
		const params = {
			root: own,
			ledger: 'failure' in ledger ? ledgerOf({ entries: [] }) : ledger,
			retired,
		}

		const lines = unnamedReceiptsLines(params)

		expect(lines).toHaveLength(expected)
	})
})
