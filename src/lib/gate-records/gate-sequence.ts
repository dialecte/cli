/**
 * One sequence of gate record numbers per store, in its git common dir: a record takes the next number under the
 * sequence's lock, and the lot's gate part folds records under the same lock, by number, never by clock.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { realPathOf } from '../file-system.ts'
import { readGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { holdsPidLock, releasePidLock, takePidLock } from '../pid-lock.ts'
import { replaceWhole } from '../store/publish.ts'
import { MILLISECONDS_PER_SECOND, STORE_FILES, STORE_FOLDER } from '../store/store.constants.ts'
import { isObject } from '../tdd/tests-record-rules.ts'
import { CHECK_STORE_FOLDER, GATE_RECORD_FILE } from './gate-records.constants.ts'
import {
	COUNTER_PATTERN,
	GATE_SEQUENCE_DAMAGED,
	GATE_SEQUENCE_FILE,
	GATE_SEQUENCE_HELD,
	GATE_SEQUENCE_HELD_UNCONFIRMED,
	GATE_SEQUENCE_LOCK_FILE,
	GATE_SEQUENCE_LOST,
	GATE_SEQUENCE_LOT_STORE,
	GATE_SEQUENCE_NOT_ON_RECORD,
	GATE_SEQUENCE_NOTHING_RUN,
	GATE_SEQUENCE_WAIT_MS,
	JSON_FILE_SUFFIX,
	MODE_PLACEHOLDER,
	WARNING_LINE_PREFIX,
	WORKTREES_FOLDER,
} from './gate-sequence.constants.ts'

import type {
	CounterRead,
	GateSequenceHold,
	GateStore,
	GateStoreAnswer,
	HeldGateSequence,
	LotFolderLookup,
	Synchronous,
} from './gate-sequence.types.ts'

/** A refusal met under the hold: answered as `{ refused }` once the lock is released. */
export class GateSequenceError extends Error {
	override name = 'GateSequenceError'
}

/**
 * The store a gate record of `root` goes to: `checkStore` when given and not the repository's own, else the git
 * common dir of `storeRoot ?? root`; a rehearsal when another repository's store is given. In a lot's own worktree a
 * given store other than the repository's is refused.
 */
export function resolveGateStore(params: {
	root: string
	storeRoot?: string
	checkStore?: string
	lotWorktree: boolean
}): GateStoreAnswer {
	const base = params.storeRoot ?? params.root
	const own = resolve(
		base,
		readGit({
			root: base,
			args: ['rev-parse', '--path-format=absolute', '--git-common-dir'],
		}).trim(),
	)
	const checkStore =
		params.checkStore !== undefined && realPathOf(params.checkStore) !== realPathOf(own)
			? params.checkStore
			: undefined
	if (params.lotWorktree && checkStore !== undefined) return { refused: GATE_SEQUENCE_LOT_STORE }
	return {
		commonDir: checkStore ?? own,
		rehearsal: params.storeRoot !== undefined || checkStore !== undefined,
	}
}

/** The worktree is a lot's own: a lot folder found, or a lot store that could not be read (fail closed). */
export function isLotWorktree(lookup: LotFolderLookup): boolean {
	return lookup !== undefined
}

/**
 * Runs `run` holding the store's gate sequence: the counter checked, the lock taken (a live holder waited for up to
 * `waitMs`), released after `run`. A damaged counter, a holder past the wait, or a `GateSequenceError` thrown inside
 * `run` is answered `{ refused }`; any other error propagates.
 */
export function withGateSequence<T extends Synchronous>(params: {
	store: GateStore
	run: (held: HeldGateSequence) => T
	waitMs?: number
}): GateSequenceHold<T> {
	const { store } = params
	// the scan of every record runs before the lock, and only when the counter is not in place
	const counter = readCounter(store)
	const unnumbered = 'fault' in counter
	if (unnumbered) {
		const refusal = counterRefusalOf({ store, counter, highest: highestGateSeq(store.commonDir) })
		if (refusal !== undefined) return { refused: refusal }
	}
	const lockPath = join(store.commonDir, GATE_SEQUENCE_LOCK_FILE)
	const deadlineMs = params.waitMs ?? GATE_SEQUENCE_WAIT_MS
	const take = takePidLock({ lockPath, deadlineMs })
	if ('heldBy' in take) {
		const values = {
			lock: lockPath,
			pid: String(take.heldBy.pid),
			seconds: String(deadlineMs / MILLISECONDS_PER_SECOND),
		}
		const template =
			take.heldBy.started === undefined ? GATE_SEQUENCE_HELD_UNCONFIRMED : GATE_SEQUENCE_HELD
		return { refused: fillMessage({ template, values }) }
	}
	try {
		return { ran: params.run(heldOf({ store, lockPath, unnumbered })) }
	} catch (error) {
		if (error instanceof GateSequenceError) return { refused: error.message }
		throw error
	} finally {
		releasePidLock({ lockPath })
	}
}

/** The next number of the held sequence, written to its counter. */
export function nextGateSeq(held: HeldGateSequence): number {
	assertLockHeld(held)
	const next = currentGateSeq(held) + 1
	replaceWhole({ path: counterPathOf(held.store), text: String(next) })
	assertLockHeld(held)
	return next
}

/** Throws a refusal when the hold's lock is no longer this process's: nothing is numbered under another's lock. */
function assertLockHeld(held: HeldGateSequence): void {
	if (!holdsPidLock({ lockPath: held.lockPath })) throw new GateSequenceError(GATE_SEQUENCE_LOST)
}

/** The highest number the held sequence ever gave (0 with no counter yet); writes nothing. */
export function currentGateSeq(held: HeldGateSequence): number {
	const counter = readCounter(held.store)
	if ('value' in counter) return counter.value
	// the hold found no counter and no numbered record: it starts at 0, with no second scan
	if (counter.fault === 'missing' && held.unnumbered) return 0
	const refusal = counterRefusalOf({
		store: held.store,
		counter,
		highest: highestGateSeq(held.store.commonDir),
	})
	if (refusal !== undefined) throw new GateSequenceError(refusal)
	return 0
}

/**
 * The highest integer `seq` any gate record of the store's common dir carries: the store's records, every worktree's
 * record files and every lot's gate part and its entries; 0 when none is numbered. Files only, no git.
 */
export function highestGateSeq(commonDir: string): number {
	const lotsFolder = join(commonDir, STORE_FOLDER)
	const numbers = [
		...jsonFilesOf(join(commonDir, CHECK_STORE_FOLDER)).flatMap(storedSeqsOf),
		...recordFilesOf(commonDir).map(recordSeqOf),
		...namesOf(join(commonDir, WORKTREES_FOLDER)).flatMap((name) =>
			recordFilesOf(join(commonDir, WORKTREES_FOLDER, name)).map(recordSeqOf),
		),
		...namesOf(lotsFolder).flatMap((name) =>
			testsSeqsOf(join(lotsFolder, name, STORE_FILES.tests)),
		),
	]
	return Math.max(0, ...numbers.filter((seq) => seq !== undefined))
}

/**
 * The line of a run whose record is not on record: `why` a refusal of the store or the hold, or the `!` line of a fold
 * that could not be written (its `! ` dropped, so the line holds one).
 */
export function notOnRecordLine(why: string): string {
	const reason = why.startsWith(WARNING_LINE_PREFIX) ? why.slice(WARNING_LINE_PREFIX.length) : why
	return fillMessage({ template: GATE_SEQUENCE_NOT_ON_RECORD, values: { why: reason } })
}

/** The line of a `command` (`gate`, `contrib`) refused before its steps: `why` the refusal; nothing ran. */
export function nothingRunLine(params: { command: string; why: string }): string {
	return fillMessage({ template: GATE_SEQUENCE_NOTHING_RUN, values: params })
}

/** The held sequence of `store`: made only by a hold. */
function heldOf(params: {
	store: GateStore
	lockPath: string
	unnumbered: boolean
}): HeldGateSequence {
	return {
		store: params.store,
		lockPath: params.lockPath,
		unnumbered: params.unnumbered,
	} as HeldGateSequence
}

function counterPathOf(store: GateStore): string {
	return join(store.commonDir, GATE_SEQUENCE_FILE)
}

/** The counter's number, or why there is none: no counter file, or a text that is no non-negative integer. */
function readCounter(store: GateStore): CounterRead {
	const text = readTextOf(counterPathOf(store))?.trim()
	if (text === undefined) return { fault: 'missing' }
	const value = Number(text)
	return COUNTER_PATTERN.test(text) && Number.isSafeInteger(value)
		? { value }
		: { fault: 'damaged' }
}

/** The text of the file at `path`; undefined when there is none. */
function readTextOf(path: string): string | undefined {
	try {
		return readFileSync(path, 'utf8')
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
		return undefined
	}
}

/**
 * The refusal of a counter not in place: a damaged one always, a missing one while a record is numbered; undefined
 * for a missing counter with no numbered record anywhere (the sequence starts).
 */
function counterRefusalOf(params: {
	store: GateStore
	counter: CounterRead
	highest: number
}): string | undefined {
	if ('value' in params.counter) return undefined
	if (params.counter.fault === 'missing' && params.highest === 0) return undefined
	const values = { file: counterPathOf(params.store), highest: String(params.highest) }
	return fillMessage({ template: GATE_SEQUENCE_DAMAGED, values })
}

/** The names a folder holds; none when it is not there. */
function namesOf(folder: string): string[] {
	try {
		return readdirSync(folder)
	} catch {
		return []
	}
}

/** The paths of the `.json` files of `folder`. */
function jsonFilesOf(folder: string): string[] {
	return namesOf(folder)
		.filter((name) => name.endsWith(JSON_FILE_SUFFIX))
		.map((name) => join(folder, name))
}

/** The paths of the gate record files (`dialecte-gate-<mode>.json`) a worktree's git folder holds. */
function recordFilesOf(gitFolder: string): string[] {
	const [prefix, suffix] = GATE_RECORD_FILE.split(MODE_PLACEHOLDER)
	return namesOf(gitFolder)
		.filter((name) => name.startsWith(prefix) && name.endsWith(suffix))
		.map((name) => join(gitFolder, name))
}

/** The JSON a file holds; undefined when it cannot be read or parsed. */
function readJson(path: string): unknown {
	try {
		return JSON.parse(readFileSync(path, 'utf8'))
	} catch {
		return undefined
	}
}

/** A value's `seq` when it is an object carrying a non-negative integer one. */
function seqOf(value: unknown): number | undefined {
	if (!isObject(value)) return undefined
	const { seq } = value
	return typeof seq === 'number' && Number.isSafeInteger(seq) && seq >= 0 ? seq : undefined
}

/** The numbers of the records a store file holds. */
function storedSeqsOf(path: string): (number | undefined)[] {
	const records = readJson(path)
	return Array.isArray(records) ? records.map(seqOf) : []
}

function recordSeqOf(path: string): number | undefined {
	return seqOf(readJson(path))
}

/** The numbers a lot's `tests.json` carries: its gate part's, and each of the part's entries'. */
function testsSeqsOf(path: string): (number | undefined)[] {
	const record = readJson(path)
	const gate = isObject(record) ? record.gate : undefined
	if (!isObject(gate)) return []
	const failures = Array.isArray(gate.failures) ? gate.failures : []
	return [seqOf(gate), ...failures.map(seqOf)]
}
