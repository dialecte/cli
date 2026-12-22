/**
 * The gate part's ledger clears an open key by recorded coverage: a passed step that selects all and names the
 * projects its command selects covers the keys of those projects, whatever it printed.
 */
import { gateRecordOf } from '../../../test/gate-record-fixtures.ts'
import { testProjectsOf } from '../gate/step-projects.ts'
import { foldGateRecords } from './gate-ledger.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord, RecordedStep } from '../gate-records/gate-records.types.ts'
import type { TestFailure, TestsRecordGate } from './tests-record.types.ts'

const HEAD_A = 'a'.repeat(40)
const TREE_A = '1'.repeat(64)
const KEY = '|node| src/a.test.ts'
const OTHER_KEY = '|node| src/b.test.ts'
const COUNTS = { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } }
const FAILED_COUNTS = { tests: { passed: 3, failed: 1, skipped: 0, total: 4 } }
const NODE_PROJECTS = ['node', 'node-indexeddb', 'node-sqlite', 'node-indexeddb-documents']

/** A test step that passed and ran no printed module, choosing its tests as `selects`, naming `projects` when given. */
function passedStep(params: {
	selects: 'all' | 'changed' | 'scoped'
	projects?: string[]
	name?: string
}): RecordedStep {
	return {
		name: params.name ?? 'tests',
		status: 'passed',
		counts: COUNTS,
		testStep: true,
		selects: params.selects,
		ranFiles: [],
		...(params.projects && { projects: params.projects }),
	}
}

/** A test step that failed `keys`, having run `ranFiles`, choosing its tests as `selects`, naming `projects` when given. */
function failedStep(params: {
	keys: string[]
	ranFiles: string[]
	selects: 'all' | 'changed' | 'scoped'
	projects?: string[]
}): RecordedStep {
	return {
		name: 'tests',
		status: 'failed',
		counts: FAILED_COUNTS,
		testStep: true,
		selects: params.selects,
		ranFiles: params.ranFiles,
		...(params.keys.length > 0 && {
			failingKeys: params.keys,
			failingCases: params.keys.map((key) => `${key} > group > one`),
		}),
		...(params.projects && { projects: params.projects }),
	}
}

/** The base a full run's scoped step measures against: not the whole suite, so a pass of every step clears nothing alone. */
const BASE: GateRecord['base'] = { commit: HEAD_A, source: 'base-branch' }

/** A passed scoped step against `BASE` that printed no module: it keeps a record from being a whole-suite pass. */
const SCOPED_COMPANION = passedStep({ selects: 'scoped', name: 'tests-scoped' })

/** A full gate record at `at` holding `steps` after a passed check. */
function record(params: {
	at: string
	steps: RecordedStep[]
	base?: GateRecord['base']
}): GateRecord {
	return gateRecordOf({
		mode: 'full',
		at: params.at,
		head: HEAD_A,
		stateHash: TREE_A,
		steps: [{ name: 'check', status: 'passed', counts: {} }, ...params.steps],
		...(params.base && { base: params.base }),
	})
}

/** The keys of the part's open entries, nameless and unknown ones as `nameless` and `unknown`. */
function openOf(part: TestsRecordGate | undefined): string[] {
	return (part?.failures ?? []).map(function labelOf(failure: TestFailure) {
		if (failure.key !== null) return failure.key
		return 'unknown' in failure ? 'unknown' : 'nameless'
	})
}

/** The open keys after a run failed each of `keys` and a later record held `steps`. */
function openAfter(params: { keys: string[]; steps: RecordedStep[] }): string[] {
	const opening = record({
		at: 'T10',
		steps: [failedStep({ keys: params.keys, ranFiles: params.keys, selects: 'scoped' })],
	})
	const later = record({
		at: 'T20',
		steps: [...params.steps, SCOPED_COMPANION],
		base: BASE,
	})
	return openOf(foldGateRecords({ previous: undefined, records: [opening, later] }))
}

describe('foldGateRecords - a passed all step clears the keys of the projects it names', () => {
	it('a passed all step naming node, no printed module → an open node key clears', () => {
		expect(
			openAfter({ keys: [KEY], steps: [passedStep({ selects: 'all', projects: ['node'] })] }),
		).toEqual([])
	})

	it('the same step → a browser key, a prefix-named project key and a bare file key stay open', () => {
		const keys = ['|browser| src/a.test.ts', '|node-indexeddb| src/a.test.ts', 'src/a.test.ts']

		expect(
			openAfter({ keys, steps: [passedStep({ selects: 'all', projects: ['node'] })] }),
		).toEqual(keys)
	})

	it('the project written Node → it clears a node key (vitest’s case rule)', () => {
		expect(
			openAfter({ keys: [KEY], steps: [passedStep({ selects: 'all', projects: ['Node'] })] }),
		).toEqual([])
	})

	it('the project written node* → it clears a node-sqlite key (the wildcard)', () => {
		expect(
			openAfter({
				keys: ['|node-sqlite| src/a.test.ts'],
				steps: [passedStep({ selects: 'all', projects: ['node*'] })],
			}),
		).toEqual([])
	})

	it('the project browser-all → it clears a browser-all (chromium) key (the instance’s parent)', () => {
		expect(
			openAfter({
				keys: ['|browser-all (chromium)| src/a.test.ts'],
				steps: [passedStep({ selects: 'all', projects: ['browser-all'] })],
			}),
		).toEqual([])
	})
})

describe('foldGateRecords - what does not cover', () => {
	it('an all step with no projects → the key stays open', () => {
		expect(openAfter({ keys: [KEY], steps: [passedStep({ selects: 'all' })] })).toEqual([KEY])
	})

	it('a list holding only a negated name → the key stays open', () => {
		expect(
			openAfter({
				keys: ['|browser| src/a.test.ts'],
				steps: [passedStep({ selects: 'all', projects: ['!node'] })],
			}),
		).toEqual(['|browser| src/a.test.ts'])
	})

	it('a mixed list with a negated parent → the instance key stays open', () => {
		const key = '|browser (chromium)| src/a.test.ts'
		const projects = testProjectsOf({
			step: {
				name: 'tests',
				run: "./node_modules/.bin/vitest run --project '*' --project '!browser'",
				counts: 'tests',
			},
			packageJson: {},
		})

		expect(openAfter({ keys: [key], steps: [passedStep({ selects: 'all', projects })] })).toEqual([
			key,
		])
	})

	it('a changed step naming node → the key stays open', () => {
		expect(
			openAfter({ keys: [KEY], steps: [passedStep({ selects: 'changed', projects: ['node'] })] }),
		).toEqual([KEY])
	})

	it('a scoped step naming node → the key stays open', () => {
		expect(
			openAfter({ keys: [KEY], steps: [passedStep({ selects: 'scoped', projects: ['node'] })] }),
		).toEqual([KEY])
	})

	it('a failed step that ran the key without failing it, beside a passed covering step → the key stays open', () => {
		expect(
			openAfter({
				keys: [KEY],
				steps: [
					failedStep({ keys: [OTHER_KEY], ranFiles: [KEY], selects: 'scoped' }),
					passedStep({ selects: 'all', projects: ['node'], name: 'tests-all' }),
				],
			}),
		).toEqual([KEY, OTHER_KEY])
	})

	it('a failed all step naming node → the key it did not fail stays open, beside the one it failed', () => {
		expect(
			openAfter({
				keys: [KEY],
				steps: [
					failedStep({ keys: [OTHER_KEY], ranFiles: [], selects: 'all', projects: ['node'] }),
				],
			}),
		).toEqual([KEY, OTHER_KEY])
	})
})

describe('foldGateRecords - a nameless entry and coverage', () => {
	/** A nameless entry: a failed step that named no key, having run `ranFiles`; then `steps` in a later record. */
	function namelessAfter(params: { ranFiles: string[]; steps: RecordedStep[] }): string[] {
		const opening = record({
			at: 'T10',
			steps: [failedStep({ keys: [], ranFiles: params.ranFiles, selects: 'scoped' })],
		})
		const later = record({
			at: 'T20',
			steps: [...params.steps, SCOPED_COMPANION],
			base: BASE,
		})
		return openOf(foldGateRecords({ previous: undefined, records: [opening, later] }))
	}

	it('a nameless entry whose ran files are all in the covered projects → it clears', () => {
		expect(
			namelessAfter({
				ranFiles: [KEY, OTHER_KEY],
				steps: [passedStep({ selects: 'all', projects: ['node'] })],
			}),
		).toEqual([])
	})

	it('a nameless entry with a ran file outside the covered projects → it stays open', () => {
		expect(
			namelessAfter({
				ranFiles: [KEY, '|browser| src/c.test.ts'],
				steps: [passedStep({ selects: 'all', projects: ['node'] })],
			}),
		).toEqual(['nameless'])
	})
})

describe('foldGateRecords - the full run that cleared nothing before', () => {
	it('an open node key, then a full record: a node all step naming the node projects and a passed scoped browser step against the base → no failure left', () => {
		const opening = record({
			at: 'T10',
			steps: [
				failedStep({
					keys: ['|node| src/store/shared-shapes.test.ts'],
					ranFiles: [],
					selects: 'all',
				}),
			],
		})
		const full = record({
			at: 'T20',
			base: BASE,
			steps: [
				passedStep({ selects: 'all', projects: NODE_PROJECTS, name: 'tests-node' }),
				passedStep({ selects: 'scoped', name: 'tests-browser' }),
			],
		})

		expect(
			(foldGateRecords({ previous: undefined, records: [opening, full] })?.failures ?? []).length,
		).toBe(0)
	})
})
