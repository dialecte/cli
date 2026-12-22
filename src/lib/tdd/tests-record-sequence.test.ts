/**
 * A lot's `tests.json` over a damaged file, seeded with no clock: the part takes the highest number of the worktree's
 * current records (hook included), folding that record when it tested something, and its one unknown entry the
 * repository's counter, so no pass numbered at or before it clears it. A file of schema 1 does not read.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	gateRecordOf,
	withHeldSequence,
	writeGateCounter,
} from '../../../test/gate-record-fixtures.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { commonGitDirOf } from '../../../test/scratch-tree.ts'
import { failureRunOf, gatePartOf } from '../../../test/tests-record-file.ts'
import { gateRecordPathsOf, gateRecordsAt } from '../gate-records/gate-records.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { TESTS_FILE_FAULTS, TESTS_RECORD_SCHEMA } from './tests-record.constants.ts'
import {
	readTestsFile,
	readTestsRecord,
	refreshGatePart,
	writeTestsRecord,
} from './tests-record.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord, RecordedStep } from '../gate-records/gate-records.types.ts'
import type { TestsRecordGate } from './tests-record.types.ts'

const HEAD_A = 'a'.repeat(40)
const HEAD_B = 'b'.repeat(40)
const TREE_A = '1'.repeat(64)
const TREE_B = '2'.repeat(64)
const KEY = '|node| src/a.test.ts'
const COUNTS = { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } }
const FAILED_COUNTS = { tests: { passed: 3, failed: 1, skipped: 0, total: 4 } }
const T10 = '2026-12-22T10:00:00.000Z'
const T11 = '2026-12-22T11:00:00.000Z'
const T12 = '2026-12-22T12:00:00.000Z'
const T13 = '2026-12-22T13:00:00.000Z'

/** What a damaged `tests.json` holds. */
const NOT_JSON = 'not json'

/** The unknown failure a `tests.json` holding `NOT_JSON` becomes. */
const DAMAGED = fillMessage({
	template: TESTS_FILE_FAULTS.damaged,
	values: { why: parseErrorOf(NOT_JSON) },
})

/** Why `text` does not parse as JSON, as the reader says it. */
function parseErrorOf(text: string): string {
	try {
		JSON.parse(text)
		return ''
	} catch (error) {
		return (error as Error).message
	}
}

/** A whole-suite pass of `KEY`. */
const WHOLE_SUITE: RecordedStep = {
	name: 'tests',
	status: 'passed',
	counts: COUNTS,
	testStep: true,
	selects: 'all',
	ranFiles: [KEY],
}

/** A scoped test step that ran and failed `KEY`, with one case. */
const FAILED_KEY: RecordedStep = {
	name: 'tests',
	status: 'failed',
	counts: FAILED_COUNTS,
	testStep: true,
	selects: 'scoped',
	ranFiles: [KEY],
	failingKeys: [KEY],
	failingCases: [`${KEY} > group > one`],
}

/** A record numbered `seq` of `mode` at `at` on tree A (or B), holding `steps` after a passed check. */
function record(params: {
	mode: GateRecord['mode']
	seq: number
	at: string
	tree: 'A' | 'B'
	steps: RecordedStep[]
	reused?: GateRecord['reused']
}): GateRecord {
	return gateRecordOf({
		mode: params.mode,
		seq: params.seq,
		at: params.at,
		head: params.tree === 'A' ? HEAD_A : HEAD_B,
		stateHash: params.tree === 'A' ? TREE_A : TREE_B,
		steps: [{ name: 'check', status: 'passed', counts: {} }, ...params.steps],
		...(params.reused && { reused: params.reused }),
	})
}

/**
 * A scratch repository whose main worktree holds `records` at their modes' record files and whose counter holds
 * `counter` (class D: chosen numbers), and a lot folder outside it whose `tests.json` is damaged.
 */
function damagedLot(params: { records: GateRecord[]; counter: number }) {
	const root = createScratchRepository({ 'src/a.ts': 'export {}\n' })
	const paths = gateRecordPathsOf(root)
	for (const written of params.records)
		writeFileSync(paths[written.mode], `${JSON.stringify(written, null, 2)}\n`)
	writeGateCounter({ commonDir: commonGitDirOf(root), value: params.counter })
	const folder = temporaryFolder('tests-record-sequence-')
	writeFileSync(join(folder, STORE_FILES.tests), NOT_JSON)
	return { root, paths, folder }
}

/** The gate part after a gate refresh under the repository's hold. */
function gateRefreshed(lot: ReturnType<typeof damagedLot>): TestsRecordGate | undefined {
	withHeldSequence({ root: lot.root }, (held) =>
		refreshGatePart({ held, folder: lot.folder, paths: lot.paths }),
	)
	return readTestsRecord({ folder: lot.folder })?.gate
}

/** The seeded unknown entry numbered `seq`, at the time of the record the seed was numbered by. */
function unknownAt(params: { seq: number; at: string }) {
	return failureRunOf({ key: null, unknown: DAMAGED, ...params })
}

describe(
	'tests.json over a damaged file, gate refresh: seeded at the highest record, its entry at the counter',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it.each([
			{
				row: 'W-9',
				what: 'a fast record (4, at T12) and a reused release record (5, at T11, replaying 1), the counter at 7',
				records: [
					record({ mode: 'fast', seq: 4, at: T12, tree: 'A', steps: [WHOLE_SUITE] }),
					record({
						mode: 'release',
						seq: 5,
						at: T11,
						tree: 'B',
						steps: [WHOLE_SUITE],
						reused: { at: T10, head: HEAD_B, seq: 1 },
					}),
				],
				counter: 7,
				expected: gatePartOf({
					mode: 'release',
					seq: 5,
					at: T10,
					head: HEAD_B,
					stateHash: TREE_B,
					...COUNTS,
					failures: [unknownAt({ seq: 7, at: T11 })],
				}),
			},
			{
				row: 'W-9b',
				what: 'a whole-suite fast pass (4, at T12) and a hook record (6, at T11), the counter at 6',
				records: [
					record({ mode: 'fast', seq: 4, at: T12, tree: 'A', steps: [WHOLE_SUITE] }),
					record({ mode: 'hook', seq: 6, at: T11, tree: 'B', steps: [WHOLE_SUITE] }),
				],
				counter: 6,
				expected: gatePartOf({
					mode: null,
					seq: 6,
					at: T11,
					head: HEAD_B,
					stateHash: TREE_B,
					failures: [unknownAt({ seq: 6, at: T11 })],
				}),
			},
		])(
			'$row: $what, a refresh, then a second -> the seeded part, unchanged by the second',
			({ records, counter, expected }) => {
				const lot = damagedLot({ records, counter })

				const first = gateRefreshed(lot)
				const second = gateRefreshed(lot)

				expect({ first, second }).toEqual({ first: expected, second: expected })
			},
		)
	},
)

/** What a tdd refresh writes the tdd part from: no case, tree A. */
const TDD_SOURCE = { at: T13, head: HEAD_A, stateHash: TREE_A, cases: [] }

describe(
	'tests.json over a damaged file, tdd refresh: the same seed',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('W-10: a whole-suite full pass (3) and a fast run failing the key (4), the counter at 4, a tdd refresh, then a gate refresh -> seeded at 4: the key open and the unknown entry open at 4; the gate refresh folds nothing more', () => {
			const lot = damagedLot({
				records: [
					record({ mode: 'full', seq: 3, at: T10, tree: 'A', steps: [WHOLE_SUITE] }),
					record({ mode: 'fast', seq: 4, at: T11, tree: 'B', steps: [FAILED_KEY] }),
				],
				counter: 4,
			})

			withHeldSequence({ root: lot.root }, (held) =>
				writeTestsRecord({
					held,
					folder: lot.folder,
					tdd: TDD_SOURCE,
					seedRecords: gateRecordsAt(lot.paths),
				}),
			)
			const afterTdd = readTestsRecord({ folder: lot.folder })
			gateRefreshed(lot)
			const afterGate = readTestsRecord({ folder: lot.folder })

			const expected = {
				schema: TESTS_RECORD_SCHEMA,
				tdd: { at: T13, head: HEAD_A, stateHash: TREE_A, cases: [], counts: {} },
				gate: gatePartOf({
					mode: 'fast',
					seq: 4,
					at: T11,
					head: HEAD_B,
					stateHash: TREE_B,
					...FAILED_COUNTS,
					failures: [
						unknownAt({ seq: 4, at: T11 }),
						failureRunOf({
							key: KEY,
							cases: [`${KEY} > group > one`],
							mode: 'fast',
							head: HEAD_B,
							stateHash: TREE_B,
							at: T11,
							seq: 4,
						}),
					],
				}),
			}
			expect({ afterTdd, afterGate }).toEqual({ afterTdd: expected, afterGate: expected })
		})
	},
)

describe('readTestsFile: schema 2', () => {
	it('W-11: a tests.json of schema 1 -> unreadable: it is no record of schema 2', () => {
		const folder = temporaryFolder('tests-record-sequence-')
		writeFileSync(
			join(folder, STORE_FILES.tests),
			`${JSON.stringify({ schema: 1, gate: gatePartOf({ mode: 'fast', at: T10, head: HEAD_A, stateHash: TREE_A }) })}\n`,
		)

		expect(readTestsFile({ folder })).toEqual({ unreadable: TESTS_FILE_FAULTS.schema })
	})
})
