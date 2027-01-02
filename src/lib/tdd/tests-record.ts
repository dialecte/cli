/**
 * A lot's `tests.json` (33CI CI2a): the public record of its tests, what a change request may show. Its tdd part is the
 * cases of the change with their status (`tdd status`), written by `tdd green`; its gate part the last gate run of the
 * worktree that ran tests, by the repository's gate sequence, and the ledger of the failures still open
 * (`foldGateRecords`), written by the gate; its runs the gate runs that did not pass (`gate-runs.ts`). Each writer
 * replaces its own part and keeps the others, under the sequence's hold; the file is written whole. Never a receipt's reason or message, nor a skipped receipt; a part with no source is
 * absent.
 */
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { errorTextOf } from '../error-reason.ts'
import { realPathOf } from '../file-system.ts'
import {
	gateRecordPathsOf,
	gateRecordsAt,
	readGateRecordFile,
} from '../gate-records/gate-records.ts'
import {
	currentGateSeq,
	resolveGateStore,
	withGateSequence,
} from '../gate-records/gate-sequence.ts'
import { computeStateHash } from '../gate-records/state-hash.ts'
import { tryReadGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readIdentity } from '../store/identity.ts'
import { replaceWhole } from '../store/publish.ts'
import { lotOfWorktree } from '../store/resolve-lot.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { TREE_MOVED_NOT_WRITTEN_REASON } from '../store/tree-moved.constants.ts'
import { foldGateRecords, seededGatePart } from './gate-ledger.ts'
import { readLedger } from './tdd-files.ts'
import { readTddState } from './tdd-state.ts'
import { isObject, testsRecordFault } from './tests-record-rules.ts'
import { gatePartPlacedAt, upgradedFromSchema1 } from './tests-record-schema-1.ts'
import {
	HEAD_ARGUMENTS,
	NO_HEAD_REASON,
	TESTS_FILE_FAULTS,
	TESTS_RECORD_SCHEMA,
	TESTS_RECORD_SCHEMA_1,
	WORKTREE_TOP_ARGUMENTS,
} from './tests-record.constants.ts'

import type { GateRecord, GateRecordPaths } from '../gate-records/gate-records.types.ts'
import type { HeldGateSequence } from '../gate-records/gate-sequence.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { PackageDeclaration } from './package-declaration.types.ts'
import type { CaseStatusLine } from './tdd.types.ts'
import type { TestCodePresence } from './test-code-presence.types.ts'
import type {
	GateRunsChange,
	TestsRecord,
	TestsRecordCase,
	TestsFileRead,
	TestsRecordGate,
	TestsRecordTdd,
	TddPartSource,
	TestsRecordRefresh,
	TestsRecordWrite,
} from './tests-record.types.ts'

/**
 * Writes the folder's `tests.json` whole: the tdd part from `tdd` when given, the gate part folded from `gateRecords`
 * when given (`foldGateRecords`), each part not given kept as the file holds it. A file that does not read, or holds a
 * field its writers never write so, keeps no part: the gate part is seeded from the worktree's current records
 * (`gateRecords` or `seedRecords`) and the gate sequence's counter, with an unknown failure (`seededGatePart`), so a
 * rewrite never drops a failure it could not read. A schema-1 file's gate part is first placed at the counter
 * (`gatePartPlacedAt`), so no record already numbered answers it. A record with no part and no file yet is not written. It runs
 * under the gate sequence's hold (`held`), so the gate part and the records it folds share one lock.
 */
export function writeTestsRecord(params: TestsRecordWrite): void {
	const path = join(params.folder, STORE_FILES.tests)
	const read = readTestsFile({ folder: params.folder })
	const damage = damageOf(read)
	const previous =
		damage === undefined && 'record' in read ? placedRecord({ read, held: params.held }) : undefined
	const tdd = params.tdd === undefined ? previous?.tdd : tddPartOf(params.tdd)
	const gate = nextGatePart({
		previous: previous?.gate,
		damage,
		refresh: params,
		held: params.held,
		now: params.now ?? new Date().toISOString(),
	})
	if (tdd === undefined && gate === undefined && !existsSync(path)) return
	const record: TestsRecord = {
		schema: TESTS_RECORD_SCHEMA,
		...(tdd !== undefined && { tdd }),
		...(gate !== undefined && { gate }),
		...(previous?.runs !== undefined && { runs: previous.runs }),
	}
	replaceWhole({ path, text: `${JSON.stringify(record, null, 2)}\n` })
}

/**
 * Under the gate sequence's hold, in a lot's own worktree: the gate part of the lot's `tests.json` in `folder`
 * (`testsRecordFolderOf`, read before the hold), from the worktree's gate records at `paths` (fast, full, hook and
 * release). The `!` line a run adds when it could not be written; undefined when it was.
 */
export function refreshGatePart(params: {
	held: HeldGateSequence
	folder: string
	paths: GateRecordPaths
}): string | undefined {
	try {
		writeTestsRecord({
			held: params.held,
			folder: params.folder,
			gateRecords: currentGateRecordsAt(params.paths),
		})
		return undefined
	} catch (error) {
		return notWrittenLine((error as Error).message)
	}
}

/**
 * Under the gate sequence's hold: the runs of the folder's `tests.json` replaced by what `change` makes of them, its
 * parts kept; the file goes when nothing is left in it. The `!` line when it could not be written.
 */
export function writeGateRuns(params: {
	held: HeldGateSequence
	folder: string
	change: GateRunsChange
}): string | undefined {
	const { held, folder } = params
	try {
		const read = readTestsFile({ folder })
		if ('unreadable' in read) return notWrittenLine(read.unreadable)
		const previous: TestsRecord =
			'record' in read ? placedRecord({ read, held }) : { schema: TESTS_RECORD_SCHEMA }
		const { runs = [], ...parts } = previous
		const changed = params.change({ runs, seq: currentGateSeq(held) })
		const path = join(folder, STORE_FILES.tests)
		if (changed.length === 0 && parts.tdd === undefined && parts.gate === undefined) {
			rmSync(path, { force: true })
			return undefined
		}
		const record: TestsRecord = { ...parts, ...(changed.length > 0 && { runs: changed }) }
		replaceWhole({ path, text: `${JSON.stringify(record, null, 2)}\n` })
		return undefined
	} catch (error) {
		return notWrittenLine(errorTextOf(error))
	}
}

/** The worktree's current gate records at `paths`: fast, full, hook and release, each mode that has a numbered one. */
function currentGateRecordsAt(paths: GateRecordPaths): GateRecord[] {
	const release = readGateRecordFile(paths.release)
	return [...gateRecordsAt(paths), ...(release ? [release] : [])]
}

/**
 * The folder of the lot whose own worktree holds `cwd`, the `tests.json` a run there writes; undefined in no lot's
 * worktree and in a lot's review throwaway (its runs are a reviewer's, on its own tree: they never stand for the lot's
 * tests). A store that cannot be read gives the `!` line a run adds, never "no lot".
 */
export function testsRecordFolderOf(params: {
	cwd: string
}): { folder: string } | { warning: string } | undefined {
	try {
		const folder = lotOfWorktree({ cwd: params.cwd })
		if (folder === undefined) return undefined
		const worktree = readIdentity({ lotFolder: folder })?.worktree
		const top = tryReadGit({ root: params.cwd, args: [...WORKTREE_TOP_ARGUMENTS] })?.trim()
		if (worktree === undefined || worktree === null || top === undefined) return undefined
		return realPathOf(worktree) === realPathOf(top) ? { folder } : undefined
	} catch (error) {
		return { warning: notWrittenLine((error as Error).message) }
	}
}

/**
 * After `tdd green` in `root`: the tdd part of the lot's `tests.json` in `folder`, the cases of the change as `tdd status`
 * reads them once the run's receipts are written, and the tree they were read on (its HEAD and state hash). It runs the collect `tdd status` runs, again: a green may target
 * some cases only, the record holds every case of the change; the reads run first, the write under the gate
 * sequence's hold of the worktree's own store. The `!` line a run adds when it could not be written, or the hold was
 * refused (its receipts stand); undefined when it was.
 */
export async function refreshTddPart(params: {
	folder: string
	root: string
	packageJson: PackageJson
	/** The run's declaration, when its entry read it. */
	declaration?: PackageDeclaration
	base: string
	/** The run's presence map of the change since the base. */
	presence: TestCodePresence
	at: string
	/**
	 * The state the run judged, or null when none was read: the part is folded only while the tree is still that state
	 * after the collect, else the not-written line is answered and nothing is written.
	 */
	judged: string | null
}): Promise<string | undefined> {
	const { folder, judged, ...read } = params
	try {
		const ledger = readLedger(read.root)
		if ('failure' in ledger) return notWrittenLine(ledger.failure)
		const state = await readTddState({ ...read, ledger })
		if ('failure' in state) return notWrittenLine(state.failure)
		const head = tryReadGit({ root: read.root, args: [...HEAD_ARGUMENTS] })?.trim()
		if (head === undefined) return notWrittenLine(NO_HEAD_REASON)
		const stateHash = computeStateHash(read.root)
		if (judged !== null && stateHash !== judged)
			return notWrittenLine(TREE_MOVED_NOT_WRITTEN_REASON)
		const tdd = { at: read.at, head, stateHash, cases: state.cases }
		// the worktree's own store: tdd green reads no given store, so it is never refused as a lot's
		const store = resolveGateStore({ root: read.root, lotWorktree: false })
		if ('refused' in store) return notWrittenLine(store.refused)
		const paths = gateRecordPathsOf(read.root)
		const hold = withGateSequence({
			store,
			run: (held) =>
				writeTestsRecord({ held, folder, tdd, seedRecords: currentGateRecordsAt(paths) }),
		})
		return 'refused' in hold ? notWrittenLine(hold.refused) : undefined
	} catch (error) {
		return notWrittenLine(errorTextOf(error))
	}
}

/** The folder's `tests.json`; undefined without one, or when it is no record of schema 1 or 2 (`readTestsFile`'s view). */
export function readTestsRecord(params: { folder: string }): TestsRecord | undefined {
	const read = readTestsFile(params)
	return 'record' in read ? read.record : undefined
}

/** The one reader of the folder's `tests.json`: absent, the record (a schema-1 one read as its own version), or why it does not read. */
export function readTestsFile(params: { folder: string }): TestsFileRead {
	const path = join(params.folder, STORE_FILES.tests)
	if (!existsSync(path)) return { absent: true }
	let parsed: unknown
	try {
		parsed = JSON.parse(readFileSync(path, 'utf8'))
	} catch (error) {
		return { unreadable: (error as Error).message }
	}
	if (!isObject(parsed)) return { unreadable: TESTS_FILE_FAULTS.noObject }
	if (parsed.schema === TESTS_RECORD_SCHEMA_1)
		return { record: upgradedFromSchema1(parsed) as TestsRecord, unsequenced: true }
	if (parsed.schema !== TESTS_RECORD_SCHEMA) return { unreadable: TESTS_FILE_FAULTS.schema }
	return { record: parsed as TestsRecord }
}

/** The tdd part of the cases of the change: each as a public row, in the given order, and the count of each status. */
function tddPartOf(params: TddPartSource): TestsRecordTdd {
	const counts: TestsRecordTdd['counts'] = {}
	for (const line of params.cases) counts[line.status] = (counts[line.status] ?? 0) + 1
	return {
		at: params.at,
		head: params.head,
		stateHash: params.stateHash,
		cases: params.cases.map(publicCaseOf),
		counts,
	}
}

/** A case status line without what stays private (its skipped receipts and their reasons). */
function publicCaseOf(line: CaseStatusLine): TestsRecordCase {
	return {
		file: line.file,
		name: line.name,
		...(line.project !== '' && { project: line.project }),
		status: line.status,
		...(line.flags.length > 0 && { flags: [...line.flags] }),
	}
}

/** The `!` line of a `tests.json` that could not be written, and why. */
function notWrittenLine(reason: string): string {
	return `! ${STORE_FILES.tests} not written: ${reason}`
}

/**
 * The gate part to write: a gate refresh folds the records into the previous part; a tdd refresh keeps the previous
 * part. Over a damaged file, both seed one part by the same rule (`seededGatePart`), from the worktree's current records
 * and the counter read under the hold; with no record, at the tdd run's tree and time, or the gate's empty tree and now.
 */
function nextGatePart(params: {
	previous: TestsRecordGate | undefined
	damage: string | undefined
	refresh: TestsRecordRefresh
	held: HeldGateSequence
	now: string
}): TestsRecordGate | undefined {
	const { damage, refresh } = params
	if (damage === undefined)
		return refresh.tdd === undefined
			? foldGateRecords({ previous: params.previous, records: refresh.gateRecords })
			: params.previous
	const counter = currentGateSeq(params.held)
	if (refresh.tdd !== undefined)
		return seededGatePart({ why: damage, records: refresh.seedRecords, own: refresh.tdd, counter })
	return seededGatePart({
		why: damage,
		records: refresh.gateRecords,
		own: { at: params.now, head: '', stateHash: '' },
		counter,
	})
}

/** The record a write starts from: an unsequenced one's gate part placed at the held sequence's counter first. */
function placedRecord(params: {
	read: { record: TestsRecord; unsequenced?: true }
	held: HeldGateSequence
}): TestsRecord {
	const { record, unsequenced } = params.read
	if (unsequenced !== true || record.gate === undefined) return record
	return {
		...record,
		gate: gatePartPlacedAt({ gate: record.gate, seq: currentGateSeq(params.held) }),
	}
}

/** Why the file's parts cannot be carried over: it does not read, or a field holds what no writer writes. */
function damageOf(read: TestsFileRead): string | undefined {
	if ('unreadable' in read)
		return fillMessage({ template: TESTS_FILE_FAULTS.damaged, values: { why: read.unreadable } })
	if (!('record' in read)) return undefined
	const field = testsRecordFault({ record: read.record })
	return field === undefined
		? undefined
		: fillMessage({
				template: TESTS_FILE_FAULTS.damaged,
				values: { why: fillMessage({ template: TESTS_FILE_FAULTS.field, values: { field } }) },
			})
}

export { testsRecordFault } from './tests-record-rules.ts'
