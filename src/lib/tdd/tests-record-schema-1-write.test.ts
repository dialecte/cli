/**
 * A write over a schema-1 `tests.json` (tdd green, a gate run): schema 2 written, the older part placed at the gate
 * sequence's counter where it is first written, so no record already on record answers it, and no unknown entry
 * invented. Each fixture is a whole file copied from a real lot store.
 */
import { copyFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	gateRecordOf,
	withHeldSequence,
	writeGateCounter,
} from '../../../test/gate-record-fixtures.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { GATE_RECORD_MODES } from '../gate-records/gate-records.constants.ts'
import { writeGateRecord } from '../gate-records/gate-records.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { writeTestsRecord } from './tests-record.ts'

import { describe, expect, it } from 'vitest'

import type {
	GateRecord,
	GateRecordPaths,
	RecordedStep,
} from '../gate-records/gate-records.types.ts'
import type { TddPartSource, TestsRecordRefresh } from './tests-record.types.ts'

/** The folder of the whole `tests.json` documents these rows read. */
const FIXTURES = join(import.meta.dirname, 'fixtures', 'tests-json')

/** The counter of the gate sequence when a row's first write runs: the highest number given so far. */
const COUNTER = 4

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

/** The writer under a hold of the folder, standing as a common dir whose counter is `COUNTER`. */
function writeHeld(params: { folder: string } & TestsRecordRefresh): void {
	writeGateCounter({ commonDir: params.folder, value: COUNTER })
	withHeldSequence({ commonDir: params.folder }, (held) => writeTestsRecord({ ...params, held }))
}

/** The gate record files of the folder, standing as a worktree's. */
function recordPathsOf(folder: string): GateRecordPaths {
	return Object.fromEntries(
		GATE_RECORD_MODES.map((mode) => [mode, join(folder, `gate-${mode}.json`)]),
	) as GateRecordPaths
}

/** A passing test step that ran `key` alone (`scoped`), or the whole suite (`all`). */
function passingStep(params: { key: string; selects: 'scoped' | 'all' }): RecordedStep {
	return {
		name: 'tests',
		status: 'passed',
		counts: { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } },
		testStep: true,
		selects: params.selects,
		ranFiles: [params.key],
	}
}

/** A fast record numbered `seq` on the tree `stateHash` whose test step passed, having run `key`. */
function passingRecord(params: { seq: number; stateHash: string; key: string }): GateRecord {
	return gateRecordOf({
		mode: 'fast',
		seq: params.seq,
		at: '2026-12-23T04:00:00.000Z',
		head: 'b'.repeat(40),
		stateHash: params.stateHash,
		steps: [passingStep({ key: params.key, selects: 'scoped' })],
	})
}

/** `schema-1-named-failure`'s gate part placed at the counter: the part and its entry numbered `COUNTER`. */
function namedPartAtCounter(): unknown {
	const { gate } = documentOf('schema-1-named-failure.json')
	const failures = gate.failures as object[]
	return { ...gate, seq: COUNTER, failures: failures.map((entry) => ({ ...entry, seq: COUNTER })) }
}

/**
 * One gate run over `schema-1-named-failure`, as the gate writes it under one hold: the start refresh with no record
 * yet (the first write), the run's record numbered by the counter, then the refresh that folds it.
 */
function gateRunOver(params: { folder: string; record: Omit<GateRecord, 'seq'> }): GateRecord {
	writeGateCounter({ commonDir: params.folder, value: COUNTER })
	return withHeldSequence({ commonDir: params.folder }, (held) => {
		writeTestsRecord({ held, folder: params.folder, gateRecords: [] })
		const written = writeGateRecord({
			held,
			paths: recordPathsOf(params.folder),
			draft: params.record,
			stored: false,
		})
		writeTestsRecord({ held, folder: params.folder, gateRecords: [written] })
		return written
	})
}

describe('writeTestsRecord over a schema-1 tests.json', () => {
	it('an empty ledger, then a tdd refresh -> schema 2, the gate part numbered at the counter, no unknown entry, the tdd part written', () => {
		const written = documentOf('schema-1-passing.json')
		const folder = folderHolding('schema-1-passing.json')

		writeHeld({ folder, tdd: TDD_SOURCE, seedRecords: [] })

		expect(fileOf(folder)).toEqual({
			schema: 2,
			tdd: TDD_PART,
			gate: { ...written.gate, seq: COUNTER, failures: [] },
		})
	})

	it('a tdd part only, then a gate refresh of a numbered pass -> a gate part of that run, the tdd part kept', () => {
		const written = documentOf('schema-1-tdd-only.json')
		const folder = folderHolding('schema-1-tdd-only.json')
		const record = passingRecord({ seq: COUNTER, stateHash: 'e'.repeat(64), key: NAMED_KEY })

		writeHeld({ folder, gateRecords: [record] })

		expect(fileOf(folder)).toEqual({
			schema: 2,
			tdd: written.tdd,
			gate: {
				mode: 'fast',
				seq: COUNTER,
				at: record.at,
				head: record.head,
				stateHash: record.stateHash,
				tests: { passed: 4, failed: 0, skipped: 0, total: 4 },
				failures: [],
			},
		})
	})

	it('a named entry, then a gate run on that entry`s own tree that ran its key, numbered after the first write -> the entry cleared, the part numbered as the run', () => {
		const written = documentOf('schema-1-named-failure.json')
		const folder = folderHolding('schema-1-named-failure.json')
		const { seq: _seq, ...draft } = passingRecord({
			seq: COUNTER + 1,
			stateHash: String(written.gate.stateHash),
			key: NAMED_KEY,
		})

		const record = gateRunOver({ folder, record: draft })

		expect((fileOf(folder) as { gate: unknown }).gate).toEqual({
			mode: 'fast',
			seq: COUNTER + 1,
			at: record.at,
			head: record.head,
			stateHash: record.stateHash,
			tests: { passed: 4, failed: 0, skipped: 0, total: 4 },
			failures: [],
		})
	})

	it('a named entry, then a gate refresh of a whole-suite pass on another tree already on record -> the entry kept, the part and the entry numbered at the counter, schema 2', () => {
		const folder = folderHolding('schema-1-named-failure.json')
		const record = gateRecordOf({
			mode: 'full',
			seq: COUNTER,
			at: '2026-12-22T23:00:00.000Z',
			head: 'b'.repeat(40),
			stateHash: 'e'.repeat(64),
			steps: [passingStep({ key: NAMED_KEY, selects: 'all' })],
		})

		writeHeld({ folder, gateRecords: [record] })

		expect(fileOf(folder)).toEqual({
			schema: 2,
			tdd: documentOf('schema-1-named-failure.json').tdd,
			gate: namedPartAtCounter(),
		})
	})

	it('a named entry, then a tdd refresh -> the part and the entry numbered at the counter, the tdd part written', () => {
		const folder = folderHolding('schema-1-named-failure.json')

		writeHeld({ folder, tdd: TDD_SOURCE, seedRecords: [] })

		expect(fileOf(folder)).toEqual({ schema: 2, tdd: TDD_PART, gate: namedPartAtCounter() })
	})

	it('a named entry, then a gate run on its own tree that replays a run from before the first write -> the entry kept', () => {
		const written = documentOf('schema-1-named-failure.json')
		const folder = folderHolding('schema-1-named-failure.json')
		const { seq: _seq, ...draft } = passingRecord({
			seq: COUNTER + 1,
			stateHash: String(written.gate.stateHash),
			key: NAMED_KEY,
		})

		gateRunOver({
			folder,
			record: {
				...draft,
				reused: { at: '2026-12-22T22:00:00.000Z', head: draft.head, seq: COUNTER - 1 },
			},
		})

		expect((fileOf(folder) as { gate: { failures: unknown } }).gate.failures).toEqual(
			(namedPartAtCounter() as { failures: unknown }).failures,
		)
	})
})
