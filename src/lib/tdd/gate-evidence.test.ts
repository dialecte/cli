/**
 * The gate part read by its tree: a part of another tree, one of this tree that judged no test file of the change, or no
 * part while the change holds test files, is a reason with the route of the first gate list that folds; no list that can
 * fold a part gives none. And the lists that fold, read from the package's gate config.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { GATE_EVIDENCE_TEXTS } from './gate-evidence.constants.ts'
import { emptyRouteOf, foldingModeOf, gateEvidenceReasonOf } from './gate-evidence.ts'

import { describe, expect, it } from 'vitest'

import type { GateStep } from '../gate/gate-config.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { FoldingMode } from './gate-evidence.types.ts'
import type { TestsRecordGate } from './tests-record.types.ts'

const TREE = '1'.repeat(64)
const OTHER_TREE = '2'.repeat(64)
const WORKTREE = '/work/lot'
const LOT = 'lot-x'
const AT = '2026-12-01T10:00:00.000Z'
const COUNTS = { tests: { passed: 4, failed: 0, skipped: 0, total: 4 } }
const FILE_COUNTS = { testFiles: { passed: 2, failed: 0, total: 2 } }
const ZERO_COUNTS = { tests: { passed: 0, failed: 0, skipped: 0, total: 0 } }
const ZERO_FILES = { testFiles: { passed: 0, failed: 0, total: 0 } }

const ALL_FOLD: FoldingMode = {
	first: 'fast',
	folds: ['fast', 'full', 'release'],
	releaseWholeSuite: true,
}
const FULL_FIRST: FoldingMode = {
	first: 'full',
	folds: ['full', 'release'],
	releaseWholeSuite: true,
}
const RELEASE_ONLY: FoldingMode = { first: 'release', folds: ['release'], releaseWholeSuite: true }
const FAST_ONLY: FoldingMode = { first: 'fast', folds: ['fast'], releaseWholeSuite: false }
const FULL_NO_WHOLE_RELEASE: FoldingMode = {
	first: 'full',
	folds: ['full', 'release'],
	releaseWholeSuite: false,
}

/** A gate part of `mode`, on `stateHash`, holding `counts`; another head than any the tree names. */
function part(params: {
	mode: 'fast' | 'full' | 'release'
	stateHash: string
	counts?: Pick<TestsRecordGate, 'tests' | 'testFiles'>
}): TestsRecordGate {
	return {
		mode: params.mode,
		at: AT,
		head: 'a'.repeat(40),
		stateHash: params.stateHash,
		failures: [],
		...params.counts,
	}
}

/** The route text of a reason: the list to run, then the approve. */
function routeOf(route: string): string {
	return fillMessage({
		template: GATE_EVIDENCE_TEXTS.route,
		values: { route, worktree: WORKTREE, lot: LOT },
	})
}

/** The reason of a part of another tree, of `mode`, with the route `route`. */
function staleOf(params: { mode: string; route: string }): string {
	return `${fillMessage({
		template: GATE_EVIDENCE_TEXTS.gateStale,
		values: { mode: params.mode, at: AT },
	})}${routeOf(params.route)}`
}

/** The reason of a part of `mode` that judged no test file of `count` the change holds, with the route `route`. */
function emptyOf(params: { mode: string; count: number; route: string }): string {
	return `${fillMessage({
		template: GATE_EVIDENCE_TEXTS.gateEmpty,
		values: { mode: params.mode, count: String(params.count) },
	})}${routeOf(params.route)}`
}

/** The reason of no part while the change holds `count` test files, with the route `route`. */
function missingOf(params: { count: number; route: string }): string {
	return `${fillMessage({
		template: GATE_EVIDENCE_TEXTS.gateMissing,
		values: { count: String(params.count) },
	})}${routeOf(params.route)}`
}

const FILE_A = 'src/a.test.ts'
const FILE_B = 'src/b.test.ts'

const REASON_ROWS: {
	label: string
	gate: TestsRecordGate | undefined
	testFiles: readonly string[] | undefined
	folding: FoldingMode | undefined
	reason: string | undefined
}[] = [
	{
		label: 'E-1 a part of another tree, default lists → stale, mode and time, route --fast',
		gate: part({ mode: 'fast', stateHash: OTHER_TREE, counts: COUNTS }),
		testFiles: [FILE_A],
		folding: ALL_FOLD,
		reason: staleOf({ mode: 'fast', route: 'fast' }),
	},
	{
		label:
			'E-2 a fast part of this tree with no counts, 2 test files, default lists → empty, route --full',
		gate: part({ mode: 'fast', stateHash: TREE }),
		testFiles: [FILE_A, FILE_B],
		folding: ALL_FOLD,
		reason: emptyOf({ mode: 'fast', count: 2, route: 'full' }),
	},
	{
		label: 'E-1 a part of another tree, the change holds no test file → stale, route --fast',
		gate: part({ mode: 'fast', stateHash: OTHER_TREE, counts: COUNTS }),
		testFiles: [],
		folding: ALL_FOLD,
		reason: staleOf({ mode: 'fast', route: 'fast' }),
	},
	{
		label: 'E-2 zero counts of tests and files read as no counts',
		gate: part({ mode: 'fast', stateHash: TREE, counts: { ...ZERO_COUNTS, ...ZERO_FILES } }),
		testFiles: [FILE_A, FILE_B],
		folding: ALL_FOLD,
		reason: emptyOf({ mode: 'fast', count: 2, route: 'full' }),
	},
	{
		label: 'a part of this tree that counts files but no tests judged the change → none',
		gate: part({ mode: 'fast', stateHash: TREE, counts: { ...ZERO_COUNTS, ...FILE_COUNTS } }),
		testFiles: [FILE_A],
		folding: ALL_FOLD,
		reason: undefined,
	},
	{
		label: 'E-3 no part, 1 test file → missing, route --fast',
		gate: undefined,
		testFiles: [FILE_A],
		folding: ALL_FOLD,
		reason: missingOf({ count: 1, route: 'fast' }),
	},
	{
		label: 'E-3 no part, 1 test file, fast list without a counting step → missing, route --full',
		gate: undefined,
		testFiles: [FILE_A],
		folding: FULL_FIRST,
		reason: missingOf({ count: 1, route: 'full' }),
	},
	{
		label: 'E-4 no part, no test file → none',
		gate: undefined,
		testFiles: [],
		folding: ALL_FOLD,
		reason: undefined,
	},
	{
		label: 'E-4 an empty part of this tree, no test file → none',
		gate: part({ mode: 'fast', stateHash: TREE }),
		testFiles: [],
		folding: ALL_FOLD,
		reason: undefined,
	},
	{
		label: 'E-5 a part naming another head, of this tree, with counts → none',
		gate: part({ mode: 'fast', stateHash: TREE, counts: COUNTS }),
		testFiles: [FILE_A],
		folding: ALL_FOLD,
		reason: undefined,
	},
	{
		label:
			'E-6 folds full and release (fast list without a counting step), stale part → route --full',
		gate: part({ mode: 'full', stateHash: OTHER_TREE, counts: COUNTS }),
		testFiles: [FILE_A],
		folding: FULL_FIRST,
		reason: staleOf({ mode: 'full', route: 'full' }),
	},
	{
		label: 'E-8 test files unknown, an empty part of this tree → none',
		gate: part({ mode: 'fast', stateHash: TREE }),
		testFiles: undefined,
		folding: ALL_FOLD,
		reason: undefined,
	},
	{
		label: 'E-7 no list folds, a stale part → none',
		gate: part({ mode: 'fast', stateHash: OTHER_TREE, counts: COUNTS }),
		testFiles: [FILE_A],
		folding: undefined,
		reason: undefined,
	},
	{
		label: 'E-7 no list folds, no part → none',
		gate: undefined,
		testFiles: [FILE_A],
		folding: undefined,
		reason: undefined,
	},
	{
		label: 'E-8 test files unknown, no part → none',
		gate: undefined,
		testFiles: undefined,
		folding: ALL_FOLD,
		reason: undefined,
	},
	{
		label: 'E-8 test files unknown, a stale part → stale',
		gate: part({ mode: 'fast', stateHash: OTHER_TREE, counts: COUNTS }),
		testFiles: undefined,
		folding: ALL_FOLD,
		reason: staleOf({ mode: 'fast', route: 'fast' }),
	},
	{
		label:
			'E-9 a full part of this tree with no counts, release folds the whole suite → empty, route --release',
		gate: part({ mode: 'full', stateHash: TREE }),
		testFiles: [FILE_A],
		folding: RELEASE_ONLY,
		reason: emptyOf({ mode: 'full', count: 1, route: 'release' }),
	},
	{
		label: 'E-10 a fast part of this tree with no counts, only fast folds → empty, route --fast',
		gate: part({ mode: 'fast', stateHash: TREE }),
		testFiles: [FILE_A],
		folding: FAST_ONLY,
		reason: emptyOf({ mode: 'fast', count: 1, route: 'fast' }),
	},
	{
		label: 'E-11 a full part with no counts, the release not the whole suite → none',
		gate: part({ mode: 'full', stateHash: TREE }),
		testFiles: [FILE_A],
		folding: FULL_NO_WHOLE_RELEASE,
		reason: undefined,
	},
	{
		label: 'E-11 a release part with no counts → none',
		gate: part({ mode: 'release', stateHash: TREE }),
		testFiles: [FILE_A],
		folding: ALL_FOLD,
		reason: undefined,
	},
]

const BASE_PACKAGE: PackageJson = {
	name: 'scratch',
	devDependencies: { vitest: '^4.1.8' },
	scripts: { check: 'true', 'test:changed': 'vitest run --changed' },
}

const COUNTING: GateStep = { name: 'tests', run: 'npx vitest run', counts: 'tests' }
const HYGIENE = [{ name: 'check', run: 'npm run check' }]

const FOLDING_ROWS: {
	label: string
	packageJson: PackageJson
	folding: FoldingMode | undefined
}[] = [
	{
		label: 'E-12 fast npm run test:changed, full and release default → full and release fold',
		packageJson: {
			...BASE_PACKAGE,
			dialecte: {
				gate: {
					fast: [
						{ name: 'tests', run: 'npm run test:changed', counts: 'tests', changedOnly: true },
					],
				},
			},
		},
		folding: { first: 'full', folds: ['full', 'release'], releaseWholeSuite: true },
	},
	{
		label: 'E-13 default lists, no CI job → fast, full and release fold',
		packageJson: BASE_PACKAGE,
		folding: ALL_FOLD,
	},
	{
		label: 'E-14 fast and full without a counting step, a counting release → release folds',
		packageJson: {
			...BASE_PACKAGE,
			dialecte: { gate: { fast: HYGIENE, full: HYGIENE, release: [COUNTING] } },
		},
		folding: RELEASE_ONLY,
	},
	{
		label: 'E-15 a gate config that does not validate → none',
		packageJson: { ...BASE_PACKAGE, dialecte: { gate: { skip: { nowhere: 'no such step' } } } },
		folding: undefined,
	},
]

const ROUTE_ROWS: {
	label: string
	mode: TestsRecordGate['mode']
	folding: FoldingMode
	route: string | undefined
}[] = [
	{ label: 'a fast part, full folds → --full', mode: 'fast', folding: ALL_FOLD, route: 'full' },
	{
		label: 'a fast part, only release folds besides → --release',
		mode: 'fast',
		folding: RELEASE_ONLY,
		route: 'release',
	},
	{
		label: 'a fast part, only fast folds → --fast',
		mode: 'fast',
		folding: FAST_ONLY,
		route: 'fast',
	},
	{
		label: 'a full part, release folds the whole suite → --release',
		mode: 'full',
		folding: FULL_FIRST,
		route: 'release',
	},
	{
		label: 'a full part, release not whole-suite → none',
		mode: 'full',
		folding: FULL_NO_WHOLE_RELEASE,
		route: undefined,
	},
	{ label: 'a release part → none', mode: 'release', folding: ALL_FOLD, route: undefined },
]

describe('the gate part read by its tree', () => {
	it.each(REASON_ROWS)('$label', ({ gate, testFiles, folding, reason }) => {
		expect(
			gateEvidenceReasonOf({
				gate,
				treeHash: TREE,
				testFiles,
				folding,
				worktree: WORKTREE,
				lot: LOT,
			}),
		).toBe(reason)
	})

	it.each(FOLDING_ROWS)('$label', ({ packageJson, folding }) => {
		expect(foldingModeOf({ packageJson })).toEqual(folding)
	})

	it.each(ROUTE_ROWS)('the route of an empty part: $label', ({ mode, folding, route }) => {
		expect(emptyRouteOf({ mode, folding })).toBe(route)
	})
})
