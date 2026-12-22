/**
 * The gate part's ledger of open failures (D2): every gate run that ran tests, numbered after the part's last, folded in
 * the order of the repository's gate sequence (never by time), opens the keys a failed test step names and clears a key
 * only when a step ran it or covers it by its recorded selection, and nothing in that run failed it; a whole-suite pass
 * clears every entry. A record clears only the entries it speaks for: seen on another tree, or before the run it stands
 * for. A run that tested nothing, a run numbered at or before the part's last and a hook's run change nothing.
 */
import { NEGATED_PROJECT_PREFIX } from '../gate/step-projects.constants.ts'
import { projectOfKey } from '../gate/step-projects.ts'
import { fileOfTestKey } from '../gate/vitest-output.ts'
import { WHOLE_SUITE_BASE_SOURCE } from './tests-record.constants.ts'
import { matchesProjectName } from './vitest-selection.ts'

import type { GateRecord, RecordedStep } from '../gate-records/gate-records.types.ts'
import type { ProbedProject } from './tdd.types.ts'
import type {
	NamedTestFailure,
	NamelessTestFailure,
	TestFailure,
	TestsRecordGate,
} from './tests-record.types.ts'

/** The gate part after folding `records` into `previous`; undefined when there is neither a part nor a run that ran tests. */
export function foldGateRecords(params: {
	previous: TestsRecordGate | undefined
	records: readonly GateRecord[]
}): TestsRecordGate | undefined {
	const { previous } = params
	const folded = params.records
		.filter(isFoldable)
		.filter((record) => previous === undefined || record.seq > previous.seq)
		.sort((one, other) => one.seq - other.seq)
	return folded.reduce<TestsRecordGate | undefined>(
		(part, record) => foldRecord({ part, record }),
		previous,
	)
}

/**
 * The gate part seeded over a `tests.json` that did not read: `seq` the highest number of the worktree's current
 * records (`records`: fast, full, hook and release), its one unknown entry numbered at the counter (`counter`) or
 * that highest, whichever is higher; the record so numbered folded into it when it tested something, else its tree and
 * time those of the record, or the caller's own (`own`) with no record.
 */
export function seededGatePart(params: {
	why: string
	records: readonly GateRecord[]
	own: Pick<TestsRecordGate, 'at' | 'head' | 'stateHash'>
	counter: number
}): TestsRecordGate {
	const highest = params.records.reduce<GateRecord | undefined>(
		(found, record) => (found === undefined || record.seq > found.seq ? record : found),
		undefined,
	)
	const seq = highest?.seq ?? 0
	const { at, head, stateHash } = highest ?? params.own
	const seed: TestsRecordGate = {
		mode: null,
		seq,
		at,
		head,
		stateHash,
		failures: [{ key: null, unknown: params.why, at, seq: Math.max(params.counter, seq) }],
	}
	if (highest === undefined || !isFoldable(highest)) return seed
	return foldRecord({ part: seed, record: highest }) ?? seed
}

/**
 * A record whose every step passed or was skipped (none failed, none left unrun), holding a test step, each test
 * step choosing the whole suite: `all`, or scoped against the empty tree (a release run).
 */
export function isWholeSuitePass(record: GateRecord): boolean {
	if (record.steps.some((step) => step.status === 'failed' || step.status === 'not-run'))
		return false
	const tested = record.steps.filter((step) => step.testStep === true)
	if (tested.length === 0) return false
	return tested.every(
		(step) =>
			step.skipsFiles !== true &&
			(step.selects === 'all' ||
				(step.selects === 'scoped' && record.base?.source === WHOLE_SUITE_BASE_SOURCE)),
	)
}

/** When a record's steps really ran (a reused record's, the run it reused): the part's time, for display only. */
function ranAtOf(record: GateRecord): string {
	return record.reused?.at ?? record.at
}

/** The run a record stands for: a reused record's, the run it replays. */
function ranSeqOf(record: GateRecord): number {
	return record.reused ? record.reused.seq : record.seq
}

/** A record's test steps that ran (marked so by the gate). */
function testStepsOf(record: GateRecord): RecordedStep[] {
	return record.steps.filter((step) => step.testStep === true)
}

/** A record the ledger folds: not a hook's, holding a test step. */
function isFoldable(record: GateRecord): boolean {
	return record.mode !== 'hook' && testStepsOf(record).length > 0
}

/**
 * Whether a record may answer a carried entry: the entry was seen on another tree, or before the run the record stands
 * for. An unknown entry has no tree: only a run numbered after it answers it.
 */
function speaksFor(params: { failure: TestFailure; record: GateRecord }): boolean {
	const { failure, record } = params
	const otherTree = 'stateHash' in failure && failure.stateHash !== record.stateHash
	return otherTree || failure.seq < ranSeqOf(record)
}

/**
 * One record folded, the part numbered as the record: the carried entries it speaks for and clears go, then the entries
 * it opens are added; the summary is its run, except for a run of steps that all measured the uncommitted work only
 * (`selects: 'uncommitted'`): it folds its ledger, its number and its time only, the earlier summary standing (none
 * without an earlier part, unless it opened a failure).
 */
function foldRecord(params: {
	part: TestsRecordGate | undefined
	record: GateRecord
}): TestsRecordGate | undefined {
	const { record } = params
	const steps = testStepsOf(record)
	const wholeSuite = isWholeSuitePass(record)
	const kept = (params.part?.failures ?? []).filter(
		(failure) => !speaksFor({ failure, record }) || !(wholeSuite || clears({ failure, steps })),
	)
	const opened = steps.flatMap((step) => openedBy({ step, record }))
	const failures = mergedFailures({ kept, opened })
	if (steps.every((step) => step.selects === 'uncommitted')) {
		if (params.part) return { ...params.part, seq: record.seq, at: ranAtOf(record), failures }
		if (opened.length === 0) return undefined
		return {
			mode: record.mode,
			seq: record.seq,
			at: ranAtOf(record),
			head: record.head,
			stateHash: record.stateHash,
			failures,
		}
	}
	const counted = steps.find(
		(step) => step.counts.tests !== undefined && step.selects !== 'uncommitted',
	)
	return {
		mode: record.mode,
		seq: record.seq,
		at: ranAtOf(record),
		head: record.head,
		stateHash: record.stateHash,
		...(counted?.counts.tests && { tests: counted.counts.tests }),
		...(counted?.counts.testFiles && { testFiles: counted.counts.testFiles }),
		failures,
	}
}

/** Whether the record's test steps clear a carried entry: a named one's key, or every key a nameless one's run ran. */
function clears(params: { failure: TestFailure; steps: readonly RecordedStep[] }): boolean {
	const { failure, steps } = params
	if (failure.key !== null) return passesKey({ key: failure.key, steps })
	if ('unknown' in failure) return false
	if (failure.ranFiles.length === 0) return false
	return failure.ranFiles.every((key) => passesKey({ key, steps }))
}

/**
 * A step that did not fail ran the key or covers it, and no step failed it: a failed step counts as failing every key
 * it ran. A key with no project matches the same file under any project, and is never covered by selection.
 */
function passesKey(params: { key: string; steps: readonly RecordedStep[] }): boolean {
	const { key, steps } = params
	function ran(step: RecordedStep): boolean {
		return [...(step.ranFiles ?? []), ...(step.failingKeys ?? [])].some((ranKey) =>
			sameTest({ key, ranKey }),
		)
	}
	if (steps.some((step) => step.status === 'failed' && ran(step))) return false
	const project = projectOfKey(key)
	return steps.some(
		(step) =>
			step.status === 'passed' &&
			((step.ranFiles ?? []).some((ranKey) => sameTest({ key, ranKey })) ||
				(project !== undefined && covers({ step, project }))),
	)
}

/** A step selecting all, whose recorded project list holds a name (not negated) that takes the project. */
function covers(params: {
	step: RecordedStep
	project: Pick<ProbedProject, 'name' | 'parent'>
}): boolean {
	const { step, project } = params
	const names = step.projects ?? []
	if (step.selects !== 'all') return false
	if (!names.some((name) => !name.startsWith(NEGATED_PROJECT_PREFIX))) return false
	return matchesProjectName({ project, names })
}

/** A key matches a ran key when they are equal, or when it has no project and names the ran key's file. */
function sameTest(params: { key: string; ranKey: string }): boolean {
	const { key, ranKey } = params
	return key === ranKey || (fileOfTestKey(key) === key && fileOfTestKey(ranKey) === key)
}

/** The entries a failed test step opens: one per key it names, else one nameless. */
function openedBy(params: { step: RecordedStep; record: GateRecord }): TestFailure[] {
	const { step, record } = params
	if (step.status !== 'failed') return []
	const run = {
		mode: record.mode,
		head: record.head,
		stateHash: record.stateHash,
		at: ranAtOf(record),
		seq: ranSeqOf(record),
	}
	const keys = step.failingKeys ?? []
	if (keys.length === 0) {
		const nameless: NamelessTestFailure = {
			key: null,
			...run,
			ranFiles: step.ranFiles ?? [],
			failed: step.counts.tests?.failed ?? null,
		}
		return [nameless]
	}
	return keys.map(function namedOf(key): NamedTestFailure {
		const cases = (step.failingCases ?? []).filter((testCase) => testCase.startsWith(`${key} > `))
		return { key, cases, ...run }
	})
}

/** The kept entries, then the opened ones; an opened named entry replaces a kept one of its key. */
function mergedFailures(params: {
	kept: readonly TestFailure[]
	opened: readonly TestFailure[]
}): TestFailure[] {
	const openedKeys = new Set(
		params.opened.flatMap((failure) => (failure.key === null ? [] : [failure.key])),
	)
	return [
		...params.kept.filter((failure) => failure.key === null || !openedKeys.has(failure.key)),
		...params.opened,
	]
}
