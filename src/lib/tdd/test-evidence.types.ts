import type { GateRunEntry } from './gate-runs.types.ts'
import type { TestFailure } from './tests-record.types.ts'

/** One failure on record, with whether it is of the committed HEAD's tree (`current`; an unknown entry has no tree). */
export type EvidenceFailure =
	| { part: 'gate'; failure: TestFailure; current: boolean }
	| { part: 'tdd'; head: string; current: boolean; cases: string[] }
	| { part: 'run'; run: GateRunEntry & { state: 'failed' } }

/** A failure of the tests themselves (the gate part's ledger, the tdd part's red cases), not a gate run that failed. */
export type FailingTests = Exclude<EvidenceFailure, { part: 'run' }>

/**
 * What the lot's tests record says of its committed HEAD: it cannot be read, it holds a failure, a gate run of this tree
 * has no result, every part passes on this tree, nothing fails but a part is of another tree or there is no gate part, or
 * there is no part to read.
 */
export type TestEvidence =
	| { state: 'unreadable'; why: string }
	| { state: 'failing'; failures: EvidenceFailure[] }
	| { state: 'unfinished'; runs: (GateRunEntry & { state: 'unfinished' })[] }
	| { state: 'passing' }
	| { state: 'stale' }
	| { state: 'none' }
