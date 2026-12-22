/**
 * the ledger never reads a record holding a step that skips files as a whole-suite pass: the carried entries of the
 * files it did not run stay open, the keys of the files it ran still clear.
 */
import { gateRecordOf } from '../../../test/gate-record-fixtures.ts'
import { foldGateRecords, isWholeSuitePass } from './gate-ledger.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord, RecordedStep } from '../gate-records/gate-records.types.ts'
import type { TestFailure } from './tests-record.types.ts'

const HEAD = 'a'.repeat(40)
const TREE = '1'.repeat(64)
const KEY = '|node| src/a.test.ts'
const OTHER_KEY = '|node| src/b.test.ts'
const COUNTS = { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } }
const FAILED_COUNTS = { tests: { passed: 3, failed: 1, skipped: 0, total: 4 } }

/** A passed `all` test step that ran `ranFiles`, skipping files when `skipsFiles` says so. */
function allStep(params: { ranFiles: string[]; skipsFiles?: true }): RecordedStep {
	return {
		name: 'tests',
		status: 'passed',
		counts: COUNTS,
		testStep: true,
		selects: 'all',
		ranFiles: params.ranFiles,
		...(params.skipsFiles && { skipsFiles: true as const }),
	}
}

function record(params: { at: string; steps: RecordedStep[] }): GateRecord {
	return gateRecordOf({
		mode: 'full',
		at: params.at,
		head: HEAD,
		stateHash: TREE,
		steps: [{ name: 'check', status: 'passed', counts: {} }, ...params.steps],
	})
}

const OPENING: RecordedStep = {
	name: 'tests',
	status: 'failed',
	counts: FAILED_COUNTS,
	testStep: true,
	selects: 'changed',
	ranFiles: [KEY, OTHER_KEY],
	failingKeys: [KEY, OTHER_KEY],
	failingCases: [`${KEY} > g > c`, `${OTHER_KEY} > g > c`],
}

const NAMELESS_OPENING: RecordedStep = {
	name: 'tests',
	status: 'failed',
	counts: FAILED_COUNTS,
	testStep: true,
	selects: 'changed',
	ranFiles: [OTHER_KEY],
}

/** The open entries' keys (`nameless` for a keyless one) after `opening` failed and `later` ran. */
function openAfter(params: { opening: RecordedStep; later: RecordedStep[] }): string[] {
	const part = foldGateRecords({
		previous: undefined,
		records: [
			record({ at: 'T10', steps: [params.opening] }),
			record({ at: 'T20', steps: params.later }),
		],
	})
	return (part?.failures ?? []).map((failure: TestFailure) => failure.key ?? 'nameless')
}

describe('isWholeSuitePass: a step that skips files', () => {
	it('a passed all step with skipsFiles → the entries of the files it did not run stay, the key it ran clears', () => {
		const later = [allStep({ ranFiles: [KEY], skipsFiles: true })]

		expect(isWholeSuitePass(record({ at: 'T20', steps: later }))).toBe(false)
		expect(openAfter({ opening: OPENING, later })).toEqual([OTHER_KEY])
	})

	it('the same record with a nameless carried entry → it stays (no ran key matches)', () => {
		expect(
			openAfter({
				opening: NAMELESS_OPENING,
				later: [allStep({ ranFiles: [KEY], skipsFiles: true })],
			}),
		).toEqual(['nameless'])
	})

	it('two all steps, one with skipsFiles → not a whole-suite pass, the other entry stays', () => {
		const later = [allStep({ ranFiles: [KEY] }), allStep({ ranFiles: [KEY], skipsFiles: true })]

		expect(isWholeSuitePass(record({ at: 'T20', steps: later }))).toBe(false)
		expect(openAfter({ opening: OPENING, later })).toEqual([OTHER_KEY])
	})
})
