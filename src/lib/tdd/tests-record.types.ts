import type { GateRecord, GateRecordMode } from '../gate-records/gate-records.types.ts'
import type { HeldGateSequence } from '../gate-records/gate-sequence.types.ts'
import type { StepCounts } from '../gate/gate.types.ts'
import type { GateRunEntry } from './gate-runs.types.ts'
import type { CaseStatus, CaseStatusLine, ReceiptFlag } from './tdd.types.ts'

/** A case of the change as a public row: where it is, its tdd status and flags; never a reason or a message. */
export type TestsRecordCase = {
	file: string
	name: string
	/** The vitest project or runner group; absent for the default one. */
	project?: string
	status: CaseStatus
	/** Absent when the case carries none. */
	flags?: ReceiptFlag[]
}

/** The tdd part: the cases of the change at the last `tdd green`, and how many hold each status. */
export type TestsRecordTdd = {
	/** ISO time of the `tdd green` that wrote it. */
	at: string
	/** The commit and the state hash of the tree the cases were read on. */
	head: string
	stateHash: string
	cases: TestsRecordCase[]
	counts: Partial<Record<CaseStatus, number>>
}

/**
 * The gate part: the last folded gate run that ran tests and the tree it ran on, and the failures still open
 * (`foldGateRecords`), in the order of the repository's gate sequence. `mode` is null only on a part seeded over a
 * `tests.json` that did not read (its one entry unknown).
 */
export type TestsRecordGate = {
	mode: GateRecordMode | null
	/** The number of the last record folded (a seeded part: the highest of the worktree's records, 0 with none). */
	seq: number
	/** When the last folded run ran (a reused run: the run that really ran its steps), for display only. */
	at: string
	head: string
	stateHash: string
	tests?: StepCounts['tests']
	testFiles?: StepCounts['testFiles']
	failures: TestFailure[]
}

/** Where and when a failure was seen: the gate run that failed it, and its number (a reused run: the run it replays). */
type FailureRun = { mode: GateRecordMode; head: string; stateHash: string; at: string; seq: number }

/** A test key a test step failed, with its cases (each `<key> > <path>`). */
export type NamedTestFailure = FailureRun & { key: string; cases: string[] }

/** A test step that failed naming no key, with the keys its failing run ran and the failed count it printed. */
export type NamelessTestFailure = FailureRun & {
	key: null
	ranFiles: string[]
	failed: number | null
}

/** A failure the cli cannot name: a `tests.json` that did not read; `seq` the counter's number when it was seeded. */
export type UnknownTestFailure = { key: null; unknown: string; at: string; seq: number }

/** An open failure of the gate part's ledger. */
export type TestFailure = NamedTestFailure | NamelessTestFailure | UnknownTestFailure

/** A lot's `tests.json`: each part absent until its writer ran. */
export type TestsRecord = {
	schema: 2
	tdd?: TestsRecordTdd
	gate?: TestsRecordGate
	/** The gate runs that did not pass, per package, tree and kind; absent when none stands. */
	runs?: GateRunEntry[]
}

/** What the tdd part is written from: the time and tree of the `tdd green`, and the cases of the change. */
export type TddPartSource = {
	at: string
	head: string
	stateHash: string
	cases: readonly CaseStatusLine[]
}

/** What the one reader of `tests.json` answers: no file, the record, or why it does not read. */
/**
 * What the one reader gives for a lot's `tests.json`: absent, the record, or why it does not read. A schema-1 file's
 * record is `unsequenced`: it has no place in the gate sequence until its first write places it (`writeTestsRecord`).
 */
export type TestsFileRead =
	| { absent: true }
	| { record: TestsRecord; unsequenced?: true }
	| { unreadable: string }

/**
 * What a write of a lot's `tests.json` refreshes: the tdd part, with the worktree's current gate records (fast, full,
 * hook and release, read under the hold) a damaged file seeds from; or the gate part, with the records it folds (a
 * damaged file seeds from them).
 */
export type TestsRecordRefresh =
	| { tdd: TddPartSource; seedRecords: readonly GateRecord[]; gateRecords?: never }
	| { tdd?: never; seedRecords?: never; gateRecords: readonly GateRecord[] }

/** A write of a lot's `tests.json` under the gate sequence's hold (`held`), in `folder`. */
export type TestsRecordWrite = {
	held: HeldGateSequence
	folder: string
	/** ISO time of the write; default: now. */
	now?: string
} & TestsRecordRefresh

/** What a write of the gate runs makes of the ones on file, given the gate sequence's current number. */
export type GateRunsChange = (params: {
	runs: readonly GateRunEntry[]
	seq: number
}) => GateRunEntry[]
