/**
 * One record is one commit on the ref of its stream, made by plumbing with a temporary index inside the git folder and
 * moved by an exact swap: no worktree, branch, user index or hook is touched. A stream that moved meanwhile is read
 * and composed on again.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { isRecord } from '../is-record.ts'
import { stableJson } from '../stable-json.ts'
import {
	contentFaultsOf,
	distinctFaultsOf,
	shapeFaultsOf,
	visibilityOfKind,
} from './compose-record.ts'
import { newestKindOf } from './kind-registry.ts'
import { readForJudge } from './read-records.ts'
import { readRefHead, readRefStream, refNameOf } from './read-stream.ts'
import { runRecordGit } from './record-git.ts'
import {
	CONFIGURED_HOOK_KEYS,
	DEFAULT_TRIES,
	INDEX_FOLDER_PREFIX,
	LOT_STREAM,
	MOST_RECORD_BYTES,
	RECORD_COMMIT_MESSAGE,
	RECORD_FILE_MODE,
	RECORD_IDENTITY,
	STORE_WHYS,
	SWAP_SETTINGS,
} from './record-store.constants.ts'
import { REFUSAL_WHYS } from './records.constants.ts'
import { standingFaultsOf } from './standing-faults.ts'

import type {
	AppendAttempt,
	AppendRecordParams,
	AppendRecordResult,
	AppendRefusal,
	AppendTurn,
	PreparedRecord,
	StreamReading,
} from './record-store.types.ts'
import type {
	ComposeRecordResult,
	FactoryRecord,
	RecordFault,
	StoredRecord,
} from './records.types.ts'

/** One commit on the ref of the record's stream, or every reason it is refused. */
export function appendRecord(params: AppendRecordParams): AppendRecordResult {
	const { root, stream, kind, registry, tries = DEFAULT_TRIES } = params
	const newest = newestKindOf({ registry, kind })
	if (newest === undefined) return refused({ field: 'kind', why: REFUSAL_WHYS.unknownKind })
	const visibility = visibilityOfKind(newest.schema) === 'local' ? 'local' : 'shared'
	const ref = refNameOf({ stream, visibility })
	const checked = runRecordGit({ root, args: ['check-ref-format', ref] })
	if (!checked.ok) {
		const named = STORE_WHYS.streamName.replace('{stream}', function streamName() {
			return stream
		})
		// git says nothing of a name it does not take: any other failure is told after it
		const why = checked.status === 1 ? named : `${named}: ${checked.why}`
		return refused({ field: 'stream', why })
	}

	let attempt: AppendAttempt = { ...params, newest, ref, visibility, firstId: undefined }
	for (let turn = 0; turn < tries; turn += 1) {
		const result = tryAppend(attempt)
		if (!('movedAfter' in result)) return result
		attempt = { ...attempt, firstId: result.movedAfter }
	}
	const why = STORE_WHYS.keptMoving
		.replace('{tries}', String(tries))
		.replace('{ref}', function refName() {
			return ref
		})
	return refused({ field: 'ref', why })
}

/** One reading, composing and swap; `movedAfter`, the composed id, when another writer came first. */
function tryAppend(append: AppendAttempt): AppendTurn {
	const { root, ref, visibility } = append
	const read = readRefStream({ root, ref, visibility })
	if (!read.ok) return read
	const prepared = preparedRecordOf({ append, stored: read.records, position: read.commits })
	if (!prepared.ok) return prepared
	const hooks = configuredHooksOf({ root })
	if (!hooks.ok) return hooks
	const disabledHooks = hooks.names
	const commit = commitOf({ root, head: read.head, prepared, disabledHooks })
	if (!commit.ok) return commit
	const { record } = prepared
	return swapped({ append, read, commit: commit.id, record, disabledHooks })
}

/** The record composed on the stream, held to its schemas, the stream and the judge, as the bytes to write. */
function preparedRecordOf(params: {
	append: AppendAttempt
	stored: readonly StoredRecord[]
	position: number
}): PreparedRecord | AppendRefusal {
	const { append, stored, position } = params
	const judged = judgedOf({ append, records: stored })
	if (!judged.ok) return judged
	const composed = composedOn({ append, records: judged.records })
	if (!composed.ok) return composed
	const { record } = composed
	if (record.id !== (append.firstId ?? record.id))
		return refused({ field: 'id', why: STORE_WHYS.anotherId })
	const misfit = misfitOf({ append, record })
	if (misfit !== undefined) return refused(misfit)
	const written = bytesOf(record)
	if (!written.ok) return written
	const { bytes } = written
	// the bytes are judged, not the object: what JSON cannot say (a NaN) is refused before it is kept
	const value = JSON.parse(bytes) as FactoryRecord
	const faults = faultsOfWritten({ append, stored, record: value })
	if (faults.length > 0) return { ok: false, faults }
	const path = `records/${value.kind}/${value.id.slice(0, 4)}/${value.id}.json`
	const candidate = { position, path, value }
	const accepted = judgedOf({ append, records: [...stored, candidate] })
	if (!accepted.ok) return accepted
	return { ok: true, record: value, path, bytes }
}

/** What compose answers; anything that is not a record or a list of faults is refused. */
function composedOn(params: {
	append: AppendAttempt
	records: readonly FactoryRecord[]
}): ComposeRecordResult {
	const { append, records } = params
	const answer: unknown = append.compose(records)
	if (isRecord(answer)) {
		if (answer.ok === true && isRecord(answer.record)) return answer as ComposeRecordResult
		if (answer.ok === false && isFaultList(answer.faults)) return answer as ComposeRecordResult
	}
	return refused({ field: 'compose', why: STORE_WHYS.notComposed })
}

function isFaultList(faults: unknown): boolean {
	if (!Array.isArray(faults) || faults.length === 0) return false
	return faults.every(function isFault(fault: unknown) {
		return isRecord(fault) && typeof fault.field === 'string' && typeof fault.why === 'string'
	})
}

/** The records of the appended kind as the judge accepts them, or its faults. */
function judgedOf(params: {
	append: AppendAttempt
	records: readonly StoredRecord[]
}): { ok: true; records: readonly FactoryRecord[] } | AppendRefusal {
	const { append, records } = params
	const { registry, repositories, kind } = append
	const judged = readForJudge({ records, registry, repositories, reads: [kind] })
	if (!judged.ok) {
		const faults = judged.faults.map(function unnamed({ field, why }) {
			return { field, why }
		})
		return { ok: false, faults }
	}
	const read = judged.records.map(function recordOf({ record }) {
		return record
	})
	return { ok: true, records: read }
}

/**
 * Why the record as written does not fit: first its schemas, every field of them (an unknown key included), and what
 * its marked values may say; then, on a record that passes, its time, its subject's stream and its standing in the
 * stream.
 */
function faultsOfWritten(params: {
	append: AppendAttempt
	stored: readonly StoredRecord[]
	record: FactoryRecord
}): readonly RecordFault[] {
	const { append, stored, record } = params
	const contentFaults = formFaultsOf({ append, record })
	if (contentFaults.length > 0) return contentFaults
	const { subject, writtenAt } = record
	if (!isRealTime(writtenAt)) return [{ field: 'writtenAt', why: STORE_WHYS.notWrittenAt }]
	const isOfTheStream =
		subject.kind === LOT_STREAM.subjectKind && `${LOT_STREAM.prefix}${subject.id}` === append.stream
	if (!isOfTheStream) return [{ field: 'subject', why: STORE_WHYS.otherSubject }]
	return standingFaultsOf({
		record,
		stream: stored.map(function heldRecord({ value }) {
			return value as FactoryRecord
		}),
	})
}

/** A time of the envelope's form that no calendar holds does not come back the same. */
function isRealTime(writtenAt: string): boolean {
	const time = new Date(writtenAt)
	return !Number.isNaN(time.getTime()) && time.toISOString() === writtenAt
}

/** The faults against the envelope and the newest schema of the kind, the one version a new record takes. */
function formFaultsOf(params: {
	append: AppendAttempt
	record: FactoryRecord
}): readonly RecordFault[] {
	const { append, record } = params
	const { newest, checks, repositories } = append
	if (record.kindVersion !== newest.version)
		return [{ field: 'kindVersion', why: STORE_WHYS.olderVersion }]
	const { schema } = newest
	return distinctFaultsOf([
		...shapeFaultsOf({ record, newest }),
		...contentFaultsOf({ record, schema, checks, repositories }),
	])
}

/** The hooks git config defines, which the writing calls turn off one by one. */
function configuredHooksOf(params: {
	root: string
}): { ok: true; names: readonly string[] } | AppendRefusal {
	const { pattern, prefix, suffix } = CONFIGURED_HOOK_KEYS
	const run = runRecordGit({
		root: params.root,
		args: ['config', '--name-only', '--get-regexp', pattern],
	})
	// exit 1: no key matches
	if (!run.ok)
		return run.status === 1 ? { ok: true, names: [] } : refused({ field: 'ref', why: run.why })
	const names = run.stdout
		.toString()
		.split('\n')
		.filter(Boolean)
		.map(function hookName(key) {
			return key.slice(prefix.length, -suffix.length)
		})
	return { ok: true, names: [...new Set(names)] }
}

/** What the record says that the call does not: its kind and its visibility. */
function misfitOf(params: {
	append: AppendAttempt
	record: FactoryRecord
}): RecordFault | undefined {
	const { append, record } = params
	const { kind, visibility } = append
	if (record.kind !== kind) return { field: 'kind', why: STORE_WHYS.otherKind }
	if (record.visibility !== visibility)
		return { field: 'visibility', why: STORE_WHYS.otherVisibility }
	return undefined
}

/** The record's file: its JSON with sorted keys and one newline. */
function bytesOf(record: FactoryRecord): { ok: true; bytes: string } | AppendRefusal {
	try {
		const bytes = `${stableJson(record)}\n`
		if (Buffer.byteLength(bytes) <= MOST_RECORD_BYTES) return { ok: true, bytes }
		const why = STORE_WHYS.tooLarge.replace('{bytes}', String(MOST_RECORD_BYTES))
		return refused({ field: 'record', why })
	} catch (error) {
		// stableJson's own words name what it refused, never a value
		const why = error instanceof TypeError ? error.message : STORE_WHYS.notPlainJson
		return refused({ field: 'record', why })
	}
}

/** The commit that adds the record's file over `head`, written to the objects only. */
function commitOf(params: {
	root: string
	head: string | undefined
	prepared: PreparedRecord
	disabledHooks: readonly string[]
}): { ok: true; id: string } | AppendRefusal {
	const { root, head, prepared, disabledHooks } = params
	const { record, path, bytes } = prepared
	const folder = runRecordGit({ root, args: ['rev-parse', '--absolute-git-dir'] })
	if (!folder.ok) return refused({ field: 'ref', why: folder.why })

	let indexFolder: string
	try {
		indexFolder = mkdtempSync(join(folder.stdout.toString().trim(), INDEX_FOLDER_PREFIX))
	} catch (error) {
		const { code } = error as NodeJS.ErrnoException
		return refused({ field: 'ref', why: `git index folder: ${String(code)}` })
	}
	const date = `${Math.floor(Date.parse(record.writtenAt) / 1000)} +0000`
	const variables = {
		GIT_INDEX_FILE: join(indexFolder, 'index'),
		GIT_AUTHOR_NAME: RECORD_IDENTITY.name,
		GIT_AUTHOR_EMAIL: RECORD_IDENTITY.email,
		GIT_AUTHOR_DATE: date,
		GIT_COMMITTER_NAME: RECORD_IDENTITY.name,
		GIT_COMMITTER_EMAIL: RECORD_IDENTITY.email,
		GIT_COMMITTER_DATE: date,
	}
	try {
		if (head !== undefined) {
			const loaded = runRecordGit({ root, args: ['read-tree', head], variables, disabledHooks })
			if (!loaded.ok) return refused({ field: 'ref', why: loaded.why })
		}
		const blob = runRecordGit({
			root,
			args: ['hash-object', '-w', '--stdin', '--no-filters'],
			input: bytes,
			disabledHooks,
		})
		if (!blob.ok) return refused({ field: 'ref', why: blob.why })
		const cached = `${RECORD_FILE_MODE},${blob.stdout.toString().trim()},${path}`
		const added = runRecordGit({
			root,
			args: ['update-index', '--add', '--cacheinfo', cached],
			variables,
			disabledHooks,
		})
		if (!added.ok) return refused({ field: 'ref', why: added.why })
		const tree = runRecordGit({ root, args: ['write-tree'], variables, disabledHooks })
		if (!tree.ok) return refused({ field: 'ref', why: tree.why })
		const parents = head === undefined ? [] : ['-p', head]
		const commit = runRecordGit({
			root,
			args: ['commit-tree', tree.stdout.toString().trim(), ...parents, '-m', RECORD_COMMIT_MESSAGE],
			variables,
			disabledHooks,
		})
		if (!commit.ok) return refused({ field: 'ref', why: commit.why })
		return { ok: true, id: commit.stdout.toString().trim() }
	} finally {
		rmSync(indexFolder, { recursive: true, force: true })
	}
}

/** The ref moved from the head read to the commit, or `movedAfter`, or git's reason when the head stayed. */
function swapped(params: {
	append: AppendAttempt
	read: Extract<StreamReading, { ok: true }>
	commit: string
	record: FactoryRecord
	disabledHooks: readonly string[]
}): AppendTurn {
	const { append, read, commit, record, disabledHooks } = params
	const { root, ref } = append
	const command =
		read.head === undefined ? `create ${ref} ${commit}` : `update ${ref} ${commit} ${read.head}`
	const swap = runRecordGit({
		root,
		// no-deref: a symbolic ref of this name is never followed to another ref
		args: ['update-ref', '--no-deref', '--stdin'],
		input: `${command}\n`,
		settings: SWAP_SETTINGS,
		disabledHooks,
	})
	if (swap.ok) return { ok: true, record, ref }
	const now = readRefHead({ root, ref })
	if (!now.ok) return now
	// git may be ended after it moved the ref
	if (now.head === commit) return { ok: true, record, ref }
	return now.head === read.head
		? refused({ field: 'ref', why: swap.why })
		: { movedAfter: record.id }
}

function refused(fault: RecordFault): AppendRefusal {
	return { ok: false, faults: [fault] }
}
