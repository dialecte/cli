/**
 * guard: the ledger as it was for the records that hold no step skipping files, and what a step that skips files
 * still does on the keys it ran. Hand-built records; the new field is cast, so the file loads at the base.
 */
import { gateRecordOf } from '../../../test/gate-record-fixtures.ts'
import { foldGateRecords } from './gate-ledger.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord, RecordedStep } from '../gate-records/gate-records.types.ts'
import type { TestFailure } from './tests-record.types.ts'

const HEAD = 'a'.repeat(40)
const TREE = '1'.repeat(64)
const KEY = '|node| src/a.test.ts'
const OTHER_KEY = '|node| src/b.test.ts'
const COUNTS = { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } }
const FAILED_COUNTS = { tests: { passed: 3, failed: 1, skipped: 0, total: 4 } }
const NAMED = 'named' as unknown as 'all'
const SKIPS = { skipsFiles: true } as unknown as Record<string, never>
const RELEASE_BASE = { commit: HEAD, source: 'release' } as unknown as GateRecord['base']

/** A passed test step selecting `selects`, having run `ranFiles`; `skipping` adds the new field (cast). */
function passedStep(params: {
	selects: 'all' | 'scoped' | 'named'
	ranFiles?: string[]
	projects?: string[]
	skipping?: boolean
}): RecordedStep {
	return {
		name: 'tests',
		status: 'passed',
		counts: COUNTS,
		testStep: true,
		selects: params.selects === 'named' ? NAMED : params.selects,
		ranFiles: params.ranFiles ?? [],
		...(params.projects && { projects: params.projects }),
		...(params.skipping && SKIPS),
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

/** The open entries' keys after `opening` failed and `later` ran (under `base` when given). */
function openAfter(params: {
	opening?: RecordedStep
	later: RecordedStep[]
	base?: GateRecord['base']
}): string[] {
	const part = foldGateRecords({
		previous: undefined,
		records: [
			record({ at: 'T10', steps: [params.opening ?? OPENING] }),
			record({ at: 'T20', steps: params.later, base: params.base }),
		],
	})
	return (part?.failures ?? []).map((failure: TestFailure) => failure.key ?? 'nameless')
}

describe('guard: the records that hold no step skipping files', () => {
	it('guard: two plain all steps → a whole-suite pass, every entry clears', () => {
		expect(
			openAfter({
				later: [passedStep({ selects: 'all' }), passedStep({ selects: 'all' })],
			}),
		).toEqual([])
	})

	it('guard: a record written before this change (all, no field) → whole, as it was', () => {
		expect(openAfter({ later: [passedStep({ selects: 'all', ranFiles: [KEY] })] })).toEqual([])
	})

	it('guard: a release-based scoped step → whole', () => {
		expect(
			openAfter({
				later: [passedStep({ selects: 'scoped' })],
				base: RELEASE_BASE,
			}),
		).toEqual([])
	})

	it('guard: a passed all step that carries a project list and no field (the --project shape) → whole', () => {
		expect(openAfter({ later: [passedStep({ selects: 'all', projects: ['web'] })] })).toEqual([])
	})
})

describe('guard: a step that skips files beside the others', () => {
	it('guard: a skipping all step beside a named step → not whole, the unrun key stays', () => {
		expect(
			openAfter({
				later: [
					passedStep({ selects: 'named' }),
					passedStep({ selects: 'all', ranFiles: [KEY], skipping: true }),
				],
			}),
		).toEqual([OTHER_KEY])
	})

	it('guard: a passed skipping step → the keys of its ran files clear', () => {
		expect(
			openAfter({
				opening: { ...OPENING, failingKeys: [KEY], ranFiles: [KEY] },
				later: [
					passedStep({ selects: 'named' }),
					passedStep({ selects: 'all', ranFiles: [KEY], skipping: true }),
				],
			}),
		).toEqual([])
	})

	it('guard: a failed skipping step → opens its failing keys, blocks the keys it ran', () => {
		const failedSkipping: RecordedStep = {
			name: 'tests',
			status: 'failed',
			counts: FAILED_COUNTS,
			testStep: true,
			selects: 'all',
			ranFiles: [KEY],
			failingKeys: [OTHER_KEY],
			failingCases: [`${OTHER_KEY} > g > c`],
			...SKIPS,
		}

		expect(
			openAfter({
				opening: { ...OPENING, failingKeys: [KEY], ranFiles: [KEY] },
				later: [failedSkipping],
			}).sort(),
		).toEqual([KEY, OTHER_KEY])
	})

	it('guard: a skipping all step that carries a project list → clears its own project key and leaves another project key open', () => {
		const browserKey = '|browser| src/c.test.ts'

		expect(
			openAfter({
				opening: {
					...OPENING,
					failingKeys: [KEY, browserKey],
					ranFiles: [KEY, browserKey],
					failingCases: [`${KEY} > g > c`, `${browserKey} > g > c`],
				},
				later: [passedStep({ selects: 'all', projects: ['node'], skipping: true })],
			}),
		).toEqual([browserKey])
	})
})
