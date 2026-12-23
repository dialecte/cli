/**
 * A `tests.json` an older cli wrote (schema 1) reads as its own version, through the one parser: each fixture is a
 * whole file copied from a real lot store (or such a copy with one change, named for its role).
 */
import { copyFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { testEvidenceOf } from './test-evidence.ts'
import { testsRecordFault } from './tests-record-rules.ts'
import { readTestsFile, readTestsRecord } from './tests-record.ts'

import { describe, expect, it } from 'vitest'

/** The folder of the whole `tests.json` documents these rows read. */
const FIXTURES = join(import.meta.dirname, 'fixtures', 'tests-json')

/** A lot folder whose `tests.json` is the fixture `name`. */
function folderHolding(name: string): string {
	const folder = temporaryFolder('dialecte-tests-schema-1-')
	copyFileSync(join(FIXTURES, name), join(folder, STORE_FILES.tests))
	return folder
}

/** A schema-1 document as the older cli wrote it: its parts, the gate part's fields and its ledger. */
type WrittenDocument = {
	[field: string]: unknown
	tdd?: unknown
	gate: { [field: string]: unknown; failures: object[] }
}

/** The fixture `name` parsed, as the older cli wrote it. */
function documentOf(name: string): WrittenDocument {
	return JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))
}

describe('readTestsFile: a schema-1 tests.json reads as its own version', () => {
	it.each([
		{
			title:
				'an empty ledger with counts -> schema 2, the gate part numbered 0, every field kept, no entry',
			name: 'schema-1-passing.json',
		},
		{
			title: 'a ledger holding one named entry -> the entry kept as written, numbered 0',
			name: 'schema-1-named-failure.json',
		},
		{
			title:
				'a ledger holding one nameless entry -> the entry kept as written, its ran keys kept, numbered 0',
			name: 'schema-1-nameless-failure.json',
		},
		{
			title:
				'a ledger holding one unknown entry -> the entry kept as written, its why kept, numbered 0',
			name: 'schema-1-unknown-failure.json',
		},
		{
			title:
				'an empty ledger whose counts still show a failed test, cleared by a later run -> the ledger kept empty, numbered 0',
			name: 'schema-1-cleared-with-counts.json',
		},
	])('$title', ({ name }) => {
		const written = documentOf(name)

		const read = readTestsFile({ folder: folderHolding(name) })

		expect(read).toEqual({
			record: {
				...written,
				schema: 2,
				gate: {
					...written.gate,
					seq: 0,
					failures: written.gate.failures.map((entry) => ({ ...entry, seq: 0 })),
				},
			},
			unsequenced: true,
		})
	})

	it.each([
		{
			title: 'a gate part with no ledger, nothing failed -> numbered 0, an empty ledger',
			name: 'schema-1-pre-ledger.json',
			failures: () => [],
		},
		{
			title:
				'a gate part with no ledger, a test failed -> one nameless entry of its own run, its failed count, no ran key',
			name: 'schema-1-pre-ledger-failed-test.json',
			failures: (gate: WrittenDocument['gate']) => [
				{
					key: null,
					mode: gate.mode,
					head: gate.head,
					stateHash: gate.stateHash,
					at: gate.at,
					seq: 0,
					ranFiles: [],
					failed: 1,
				},
			],
		},
		{
			title:
				'a gate part with no ledger, a test file failed and no test -> one nameless entry of its own run, no count',
			name: 'schema-1-pre-ledger-failed-file.json',
			failures: (gate: WrittenDocument['gate']) => [
				{
					key: null,
					mode: gate.mode,
					head: gate.head,
					stateHash: gate.stateHash,
					at: gate.at,
					seq: 0,
					ranFiles: [],
					failed: null,
				},
			],
		},
	])('$title', ({ name, failures }) => {
		const written = documentOf(name)

		const read = readTestsFile({ folder: folderHolding(name) })

		expect(read).toEqual({
			record: {
				...written,
				schema: 2,
				gate: { ...written.gate, seq: 0, failures: failures(written.gate) },
			},
			unsequenced: true,
		})
	})

	it('a record with a tdd part only -> schema 2, the tdd part as written, no gate part', () => {
		const written = documentOf('schema-1-tdd-only.json')

		const read = readTestsFile({ folder: folderHolding('schema-1-tdd-only.json') })

		expect(read).toEqual({ record: { schema: 2, tdd: written.tdd }, unsequenced: true })
	})

	it('a ledger entry missing its time -> read, and judged by the one rule: the field failures', () => {
		const read = readTestsFile({ folder: folderHolding('schema-1-broken-entry.json') })

		expect('record' in read && testsRecordFault({ record: read.record })).toBe('failures')
	})
})

describe('readTestsFile: only a schema-1 file reads as unsequenced', () => {
	it('a schema-2 file -> its record as written, not unsequenced', () => {
		const read = readTestsFile({ folder: folderHolding('schema-2-passing.json') })

		expect(read).toEqual({ record: documentOf('schema-2-passing.json') })
	})
})

describe('readTestsFile: only a file that truly does not read is unreadable', () => {
	it.each([
		{ title: 'a schema 3 -> no record of schema 1 or 2', name: 'schema-3.json' },
		{ title: 'no schema -> no record of schema 1 or 2', name: 'no-schema.json' },
	])('$title', ({ name }) => {
		const read = readTestsFile({ folder: folderHolding(name) })

		expect(read).toEqual({ unreadable: 'it is no record of schema 1 or 2' })
	})
})

describe('the readers of a schema-1 tests.json write nothing', () => {
	it('testEvidenceOf, then readTestsRecord -> the file keeps its bytes', () => {
		const folder = folderHolding('schema-1-passing.json')
		const before = readFileSync(join(folder, STORE_FILES.tests))

		testEvidenceOf({ lotFolder: folder, worktree: folder })
		readTestsRecord({ folder })

		expect(readFileSync(join(folder, STORE_FILES.tests))).toEqual(before)
	})
})
