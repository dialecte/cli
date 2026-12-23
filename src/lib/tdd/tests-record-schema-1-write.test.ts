/**
 * A write over a schema-1 `tests.json` (tdd green, a gate run): schema 2 written, the older part carried or folded by
 * number, no unknown entry invented. Each fixture is a whole file copied from a real lot store.
 */
import { copyFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { gateRecordOf, withHeldSequence } from '../../../test/gate-record-fixtures.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { writeTestsRecord } from './tests-record.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord } from '../gate-records/gate-records.types.ts'
import type { TddPartSource, TestsRecordRefresh } from './tests-record.types.ts'

/** The folder of the whole `tests.json` documents these rows read. */
const FIXTURES = join(import.meta.dirname, 'fixtures', 'tests-json')

/** The file the named entry of `schema-1-named-failure` failed. */
const NAMED_KEY = 'src/commands/lot-describe.test.ts'

/** What a tdd green hands the writer: no case, its own tree and time. */
const TDD_SOURCE: TddPartSource = {
	at: '2026-12-23T03:00:00.000Z',
	head: 'c'.repeat(40),
	stateHash: 'c'.repeat(64),
	cases: [],
}

/** The tdd part that source writes. */
const TDD_PART = {
	at: TDD_SOURCE.at,
	head: TDD_SOURCE.head,
	stateHash: TDD_SOURCE.stateHash,
	cases: [],
	counts: {},
}

/** A lot folder whose `tests.json` is the fixture `name`. */
function folderHolding(name: string): string {
	const folder = temporaryFolder('dialecte-tests-schema-1-write-')
	copyFileSync(join(FIXTURES, name), join(folder, STORE_FILES.tests))
	return folder
}

/** The fixture `name` parsed, as the older cli wrote it. */
function documentOf(name: string): {
	[field: string]: unknown
	gate: { [field: string]: unknown }
} {
	return JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))
}

/** The folder's `tests.json`, parsed. */
function fileOf(folder: string): unknown {
	return JSON.parse(readFileSync(join(folder, STORE_FILES.tests), 'utf8'))
}

/** The writer under a hold of the folder, standing as a common dir with no counter and no record. */
function writeHeld(params: { folder: string } & TestsRecordRefresh): void {
	withHeldSequence({ commonDir: params.folder }, (held) => writeTestsRecord({ ...params, held }))
}

/** A fast record numbered `seq` on the tree `stateHash` whose test step passed, having run `key`. */
function passingRecord(params: { seq: number; stateHash: string; key: string }): GateRecord {
	return gateRecordOf({
		mode: 'fast',
		seq: params.seq,
		at: '2026-12-23T04:00:00.000Z',
		head: 'b'.repeat(40),
		stateHash: params.stateHash,
		steps: [
			{
				name: 'tests',
				status: 'passed',
				counts: { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } },
				testStep: true,
				selects: 'scoped',
				ranFiles: [params.key],
			},
		],
	})
}

describe('writeTestsRecord over a schema-1 tests.json', () => {
	it('an empty ledger, then a tdd refresh -> schema 2, the gate part carried numbered 0, no unknown entry, the tdd part written', () => {
		const written = documentOf('schema-1-passing.json')
		const folder = folderHolding('schema-1-passing.json')

		writeHeld({ folder, tdd: TDD_SOURCE, seedRecords: [] })

		expect(fileOf(folder)).toEqual({
			schema: 2,
			tdd: TDD_PART,
			gate: { ...written.gate, seq: 0, failures: [] },
		})
	})

	it('a tdd part only, then a gate refresh of a numbered pass -> a gate part of that run, the tdd part kept', () => {
		const written = documentOf('schema-1-tdd-only.json')
		const folder = folderHolding('schema-1-tdd-only.json')
		const record = passingRecord({ seq: 3, stateHash: 'e'.repeat(64), key: NAMED_KEY })

		writeHeld({ folder, gateRecords: [record] })

		expect(fileOf(folder)).toEqual({
			schema: 2,
			tdd: written.tdd,
			gate: {
				mode: 'fast',
				seq: 3,
				at: record.at,
				head: record.head,
				stateHash: record.stateHash,
				tests: { passed: 4, failed: 0, skipped: 0, total: 4 },
				failures: [],
			},
		})
	})

	it('a named entry, then a pass numbered 5 on that entry`s own tree that ran its key -> the entry cleared, the part numbered 5', () => {
		const written = documentOf('schema-1-named-failure.json')
		const folder = folderHolding('schema-1-named-failure.json')
		const record = passingRecord({
			seq: 5,
			stateHash: String(written.gate.stateHash),
			key: NAMED_KEY,
		})

		writeHeld({ folder, gateRecords: [record] })

		expect((fileOf(folder) as { gate: unknown }).gate).toEqual({
			mode: 'fast',
			seq: 5,
			at: record.at,
			head: record.head,
			stateHash: record.stateHash,
			tests: { passed: 4, failed: 0, skipped: 0, total: 4 },
			failures: [],
		})
	})
})
