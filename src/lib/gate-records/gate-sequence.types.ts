import type { testsRecordFolderOf } from '../tdd/tests-record.ts'
import type { GateRecordPaths } from './gate-records.types.ts'

/** The store a gate record goes to: its git common dir, and whether it is another repository's (a rehearsal). */
export type GateStore = { commonDir: string; rehearsal: boolean }

/** What `resolveGateStore` answers: the store, or why a given store is refused. */
export type GateStoreAnswer = GateStore | { refused: string }

/** Only `withGateSequence` makes one: a writer asking for it runs under the sequence's lock. */
declare const HELD_GATE_SEQUENCE: unique symbol

/**
 * The gate sequence held: the store it numbers, its lock's path, and whether the hold found no counter and no numbered record (the
 * sequence starts at 0); branded so that only a hold makes one.
 */
export type HeldGateSequence = {
	readonly store: GateStore
	readonly lockPath: string
	readonly unnumbered: boolean
	readonly [HELD_GATE_SEQUENCE]: true
}

/** The counter read: its number, or no counter file, or a text that is no non-negative integer. */
export type CounterRead = { value: number } | { fault: 'missing' | 'damaged' }

/** What a hold's `run` may answer: any value but a promise (the lock is released before a promise settles). */
export type Synchronous =
	| void
	| undefined
	| null
	| boolean
	| number
	| string
	| (object & { then?: never })

/** What a hold answers: what its `run` answered, or why it was refused (`run` not called). */
export type GateSequenceHold<T> = { ran: T } | { refused: string }

/** What finding the lot of a worktree answers: its folder, a lot store that could not be read, or no lot. */
export type LotFolderLookup = ReturnType<typeof testsRecordFolderOf>

/**
 * Where a run's gate record goes, read before any hold: the store, the worktree's record files and the lot whose own
 * worktree it is (its `tests.json` folded under the same hold).
 */
export type GateRecordPlace = { store: GateStore; paths: GateRecordPaths; lot: LotFolderLookup }
