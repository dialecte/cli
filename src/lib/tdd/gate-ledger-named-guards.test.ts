import { gateRecordOf } from '../../../test/gate-record-fixtures.ts'
import { owedFilesOf } from '../gate/owed-keys.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { foldGateRecords } from './gate-ledger.ts'
/**
 * guard: the ledger clears nothing on the recorded fact of a name-narrowed step (`selects: 'named'`, no ran file),
 * through the readers it already has. The files import only what the base holds, `named` is cast to the base's type.
 */
import { TEST_EVIDENCE_TEXTS } from './test-evidence.constants.ts'
import { evidenceRefusalOf, testEvidenceFrom } from './test-evidence.ts'
import { TESTS_RECORD_SCHEMA } from './tests-record.constants.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord, RecordedStep } from '../gate-records/gate-records.types.ts'
import type { TestFailure, TestsRecordGate } from './tests-record.types.ts'

const HEAD = 'a'.repeat(40)
const TREE = '1'.repeat(64)
const KEY = '|node| src/a.test.ts'
const OTHER_KEY = '|node| src/b.test.ts'
const COUNTS = { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } }
const FAILED_COUNTS = { tests: { passed: 3, failed: 1, skipped: 0, total: 4 } }
const NAMED = 'named' as unknown as 'all'

/** A passed test step: choosing as `selects`, naming `projects` when given, having run `ranFiles`. */
function passedStep(params: {
	selects: 'all' | 'changed' | 'named'
	ranFiles?: string[]
	projects?: string[]
}): RecordedStep {
	return {
		name: 'tests',
		status: 'passed',
		counts: COUNTS,
		testStep: true,
		selects: params.selects === 'named' ? NAMED : params.selects,
		ranFiles: params.ranFiles ?? [],
		...(params.projects && { projects: params.projects }),
	}
}

/** A failed named test step with `keys` failing (none: no `FAIL` line printed). */
function failedNamedStep(params: { keys: string[] }): RecordedStep {
	return {
		name: 'tests',
		status: 'failed',
		counts: FAILED_COUNTS,
		testStep: true,
		selects: NAMED,
		ranFiles: [],
		...(params.keys.length > 0 && {
			failingKeys: params.keys,
			failingCases: params.keys.map((key) => `${key} > g > c`),
		}),
	}
}

function record(params: {
	at: string
	steps: RecordedStep[]
	base?: GateRecord['base']
}): GateRecord {
	return gateRecordOf({
		mode: 'full',
		at: params.at,
		head: HEAD,
		stateHash: TREE,
		steps: [{ name: 'check', status: 'passed', counts: {} }, ...params.steps],
		...(params.base && { base: params.base }),
	})
}

const FAILED_ALL_ON = { commit: HEAD, source: 'base-branch' } as const

/** What the part holds after `opening` steps failed and `later` steps ran; the open entries' keys, `nameless` for a keyless one. */
function openAfter(params: { opening: RecordedStep[]; later: RecordedStep[] }): string[] {
	const part: TestsRecordGate | undefined = foldGateRecords({
		previous: undefined,
		records: [
			record({ at: 'T10', steps: params.opening }),
			record({ at: 'T20', steps: params.later, base: FAILED_ALL_ON }),
		],
	})
	return (part?.failures ?? []).map((failure: TestFailure) => failure.key ?? 'nameless')
}

const OPENING_KEY: RecordedStep = {
	name: 'tests',
	status: 'failed',
	counts: FAILED_COUNTS,
	testStep: true,
	selects: 'changed',
	ranFiles: [KEY],
	failingKeys: [KEY],
	failingCases: [`${KEY} > g > c`],
}

describe('guard: the ledger and a name-narrowed step', () => {
	it('guard: a named pass with no ran file → the open key stays open', () => {
		expect(
			openAfter({
				opening: [OPENING_KEY],
				later: [passedStep({ selects: 'named' })],
			}),
		).toEqual([KEY])
	})

	it('guard: a named step beside a plain pass of one file → that file clears, the other stays (no whole-suite pass)', () => {
		const opening: RecordedStep = {
			...OPENING_KEY,
			failingKeys: [KEY, OTHER_KEY],
			ranFiles: [KEY, OTHER_KEY],
		}

		expect(
			openAfter({
				opening: [opening],
				later: [
					passedStep({ selects: 'named' }),
					passedStep({ selects: 'changed', ranFiles: [KEY] }),
				],
			}),
		).toEqual([OTHER_KEY])
	})

	it('guard: a record of one named step and no other test step → no whole-suite pass, the entries of two files stay', () => {
		const opening: RecordedStep = {
			...OPENING_KEY,
			failingKeys: [KEY, OTHER_KEY],
			ranFiles: [KEY, OTHER_KEY],
		}

		expect(
			openAfter({
				opening: [opening],
				later: [passedStep({ selects: 'named' })],
			}),
		).toEqual([KEY, OTHER_KEY])
	})

	it('guard: a named step with a stale project list → covers no key', () => {
		expect(
			openAfter({
				opening: [OPENING_KEY],
				later: [passedStep({ selects: 'named', projects: ['node'] })],
			}),
		).toEqual([KEY])
	})

	it('guard: a nameless entry whose ran files a named step lists → stays open', () => {
		const keyless: RecordedStep = {
			name: 'tests',
			status: 'failed',
			counts: FAILED_COUNTS,
			testStep: true,
			selects: 'changed',
			ranFiles: [KEY],
		}

		expect(
			openAfter({
				opening: [keyless],
				later: [passedStep({ selects: 'named', ranFiles: [] })],
			}),
		).toEqual(['nameless'])
	})

	it('guard: a failed named step → opens its keys, another carried key stays open', () => {
		const part = foldGateRecords({
			previous: undefined,
			records: [
				record({
					at: 'T10',
					steps: [{ ...OPENING_KEY, failingKeys: [OTHER_KEY], ranFiles: [OTHER_KEY] }],
				}),
				record({ at: 'T20', steps: [failedNamedStep({ keys: [KEY] })] }),
			],
		})

		expect(part?.failures?.map((failure) => failure.key).sort()).toEqual([KEY, OTHER_KEY])
	})

	it('guard: a named pass beside a plain pass that ran the file whole → the key clears', () => {
		expect(
			openAfter({
				opening: [OPENING_KEY],
				later: [
					passedStep({ selects: 'named' }),
					passedStep({ selects: 'changed', ranFiles: [KEY] }),
				],
			}),
		).toEqual([])
	})

	it('guard: a record written before this change (selects all, the file listed) → folds as it did', () => {
		expect(
			openAfter({
				opening: [OPENING_KEY],
				later: [passedStep({ selects: 'all', ranFiles: [KEY] })],
			}),
		).toEqual([])
	})

	it('guard: a failed named step with no key → one nameless entry that no named pass clears', () => {
		const part = foldGateRecords({
			previous: undefined,
			records: [
				record({ at: 'T10', steps: [failedNamedStep({ keys: [] })] }),
				record({ at: 'T20', steps: [passedStep({ selects: 'named' })] }),
			],
		})

		expect(part?.failures).toEqual([
			expect.objectContaining({ key: null, ranFiles: [], failed: 1 }),
		])
	})

	it('guard: that nameless entry → a later whole-suite pass clears it', () => {
		const part = foldGateRecords({
			previous: undefined,
			records: [
				record({ at: 'T10', steps: [failedNamedStep({ keys: [] })] }),
				record({ at: 'T20', steps: [passedStep({ selects: 'named' })] }),
				record({ at: 'T30', steps: [passedStep({ selects: 'all', ranFiles: [KEY] })] }),
			],
		})

		expect(part?.failures).toEqual([])
	})

	it('guard: that nameless entry → owes no file, and the evidence asks for a whole-suite run', () => {
		const run = {
			mode: 'full',
			head: HEAD,
			stateHash: TREE,
			at: 'T10',
			seq: 0,
		} as const
		const nameless: TestFailure = { key: null, ...run, ranFiles: [], failed: 1 }

		const owed = owedFilesOf({ failures: [nameless], hasFile: () => true })
		const evidence = testEvidenceFrom({
			read: {
				record: { schema: TESTS_RECORD_SCHEMA, gate: { ...run, failures: [nameless] } },
			},
			treeHash: TREE,
			heldFiles: new Set(),
		})

		expect(owed.files).toEqual([])
		const advice = fillMessage({
			template: TEST_EVIDENCE_TEXTS.fixWholeSuite,
			values: { worktree: '/w' },
		})
		expect(evidenceRefusalOf({ evidence, worktree: '/w' })?.endsWith(`: ${advice}`)).toBe(true)
	})
})
