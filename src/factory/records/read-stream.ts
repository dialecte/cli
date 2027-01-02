/**
 * The stored records of one ref, read by plumbing alone. A read that fails is a refusal, never an empty stream; a
 * stream that is damaged is refused whole.
 */
import { readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { isRecord } from '../is-record.ts'
import { runRecordGit } from './record-git.ts'
import {
	DAMAGE_WHYS,
	REF_ROOTS,
	STORE_WHYS,
	STREAM_NAME_PATTERN,
	SUBJECT_STREAMS,
} from './record-store.constants.ts'
import { RECORD_PATH_PATTERN } from './records.constants.ts'

import type {
	AddedFile,
	ReadRefParams,
	ReadStreamParams,
	ReadStreamResult,
	RefHeadResult,
	StreamReading,
	StreamRefParams,
} from './record-store.types.ts'
import type { RecordFault, StoredRecord } from './records.types.ts'

/**
 * The commit the full ref names. A symbolic ref, a ref of anything but a commit and a refs folder that cannot be read
 * are refused; only a clean answer with no line of that name, in a folder that reads, is an absent ref.
 */
export function readRefHead(params: StreamRefParams): RefHeadResult {
	const { root, ref } = params
	const run = runRecordGit({
		root,
		args: ['for-each-ref', '--format=%(refname) %(objectname)', ref],
	})
	if (!run.ok) return unreadable(run.why)
	// a ref git ignores as broken is told on stderr, with exit 0
	if (run.stderr !== '') return unreadable(run.why)
	const symbolic = runRecordGit({ root, args: ['symbolic-ref', '-q', ref] })
	if (symbolic.ok) return unreadable(whyOfRef({ why: STORE_WHYS.symbolicRef, ref }))
	// exit 1 is a plain ref; git says no more than "no such ref" of a folder it cannot read
	if (symbolic.status !== 1) return unreadable(`${symbolic.why} (${ref})`)
	const line = linesOf(run.stdout).find(function isOfTheRef(text) {
		return text.startsWith(`${ref} `)
	})
	const head = line?.slice(ref.length + 1)
	const fault = head === undefined ? folderFaultOf({ root, ref }) : typeFaultOf({ root, ref, head })
	return fault === undefined ? { ok: true, head } : unreadable(fault)
}

/** Why the object a ref names is no commit; a missing object is left to the read of the history. */
function typeFaultOf(params: { root: string; ref: string; head: string }): string | undefined {
	const { root, ref, head } = params
	const run = runRecordGit({ root, args: ['cat-file', '--batch-check'], input: `${head}\n` })
	if (!run.ok) return run.why
	const [, type] = run.stdout.toString().trim().split(' ')
	if (type === 'commit' || type === 'missing') return undefined
	return whyOfRef({ why: STORE_WHYS.notCommit, ref })
}

/** Why no line for a ref may not mean no ref: git lists nothing of a folder it cannot read, and says nothing. */
function folderFaultOf(params: StreamRefParams): string | undefined {
	const { root, ref } = params
	const run = runRecordGit({ root, args: ['rev-parse', '--git-common-dir'] })
	if (!run.ok) return run.why
	try {
		readdirSync(resolve(root, run.stdout.toString().trim(), dirname(ref)))
		return undefined
	} catch (error) {
		const { code } = error as NodeJS.ErrnoException
		if (code === 'ENOENT') return undefined
		return whyOfRef({ why: STORE_WHYS.refsFolder, ref }).replace('{code}', String(code))
	}
}

function whyOfRef(params: { why: string; ref: string }): string {
	return params.why.replace('{ref}', function refName() {
		return params.ref
	})
}

/** The name of the stream that keeps the records about a subject. */
export function streamOf(params: {
	subject: { kind: keyof typeof SUBJECT_STREAMS; id: string }
}): string {
	const { kind, id } = params.subject
	return `${SUBJECT_STREAMS[kind]}${id}`
}

/** The records of a stream in the order they were appended, of the visibility asked. */
export function readStream(params: ReadStreamParams): ReadStreamResult {
	const { root, stream, visibility } = params
	const ref = refNameOf({ stream, visibility })
	const fault = streamNameFaultOf({ root, ref, stream })
	if (fault !== undefined) return refused(fault.fault)
	const read = readRefStream({ root, ref, visibility })
	return read.ok ? { ok: true, records: read.records } : read
}

/**
 * Why `stream` names no ref: another spelling than the one a stream has, or a name git takes no ref for. Asked before
 * anything is read or written. `unnameable` is true when the name itself is refused, false when git could not say.
 */
export function streamNameFaultOf(
	params: StreamRefParams & { stream: string },
): { unnameable: boolean; fault: RecordFault } | undefined {
	const { root, ref, stream } = params
	function named(why: string): string {
		return why.replace('{stream}', function streamName() {
			return stream
		})
	}
	// first: no git call takes a name holding a NUL byte
	if (!STREAM_NAME_PATTERN.test(stream))
		return {
			unnameable: true,
			fault: { field: 'stream', why: named(STORE_WHYS.streamSpelling) },
		}
	const checked = runRecordGit({ root, args: ['check-ref-format', ref] })
	if (checked.ok) return undefined
	const why = named(STORE_WHYS.streamName)
	// git says nothing of a name it does not take: any other failure is told after it
	const unnameable = checked.status === 1
	return {
		unnameable,
		fault: { field: 'stream', why: unnameable ? why : `${why}: ${checked.why}` },
	}
}

/** The ref a stream is kept on, for records of the visibility given. */
export function refNameOf(params: Pick<ReadStreamParams, 'stream' | 'visibility'>): string {
	return `${REF_ROOTS[params.visibility]}/${params.stream}`
}

/** The records of a ref in the order of its commits, each commit one more position. */
export function readRefStream(params: ReadRefParams): StreamReading {
	const { root, ref, visibility } = params
	const read = readRefHead({ root, ref })
	if (!read.ok) return read
	const { head } = read
	if (head === undefined) return { ok: true, head, commits: 0, records: [] }

	const history = runRecordGit({
		root,
		args: ['rev-list', '--reverse', '--topo-order', '--parents', head],
	})
	if (!history.ok) return unreadable(history.why)
	const lines = linesOf(history.stdout).map(function ids(line) {
		return line.split(' ')
	})
	const merge = lines.find(function hasTwoParents(ids) {
		return ids.length > 2
	})
	if (merge !== undefined) return refused({ field: merge[0], why: DAMAGE_WHYS.parents })
	const commits = lines.map(function commitOf([commit]) {
		return commit
	})

	const added = addedFilesOf({ root, commits })
	if (!added.ok) return added
	const records = storedRecordsOf({ root, visibility, files: added.files })
	if (!records.ok) return records
	return { ok: true, head, commits: commits.length, records: records.records }
}

/** The files the commits add; a commit that does anything else, or adds nothing, damages the stream. */
function addedFilesOf(params: {
	root: string
	commits: readonly string[]
}): { ok: true; files: AddedFile[] } | { ok: false; faults: readonly RecordFault[] } {
	const { root, commits } = params
	const run = runRecordGit({
		root,
		args: ['diff-tree', '--stdin', '--root', '-r', '--no-renames', '--name-status'],
		input: commits.map((commit) => `${commit}\n`).join(''),
	})
	if (!run.ok) return unreadable(run.why)
	const changes = changesByCommit(linesOf(run.stdout))
	const files: AddedFile[] = []
	for (const [position, commit] of commits.entries()) {
		// a commit that changes nothing is not named in the answer
		const changed = changes.get(commit) ?? []
		if (changed.length === 0) return refused({ field: commit, why: DAMAGE_WHYS.noRecord })
		for (const { status, path } of changed) {
			if (status !== 'A') return refused({ field: commit, why: DAMAGE_WHYS.notOnlyAdded })
			if (!RECORD_PATH_PATTERN.test(path))
				return refused({ field: path, why: DAMAGE_WHYS.notRecordPath })
			files.push({ position, commit, path })
		}
	}
	return { ok: true, files }
}

/** The answer of `diff-tree --stdin`: a commit's id, then one `status<TAB>path` line per file it changes. */
function changesByCommit(lines: readonly string[]) {
	const changes = new Map<string, { status: string; path: string }[]>()
	let current: { status: string; path: string }[] = []
	for (const line of lines) {
		const separator = line.indexOf('\t')
		if (separator === -1) {
			current = []
			changes.set(line, current)
			continue
		}
		current.push({ status: line.slice(0, separator), path: line.slice(separator + 1) })
	}
	return changes
}

function storedRecordsOf(params: {
	root: string
	visibility: ReadRefParams['visibility']
	files: readonly AddedFile[]
}): { ok: true; records: StoredRecord[] } | { ok: false; faults: readonly RecordFault[] } {
	const { root, visibility, files } = params
	const run = runRecordGit({
		root,
		args: ['cat-file', '--batch'],
		input: files.map(({ commit, path }) => `${commit}:${path}\n`).join(''),
	})
	if (!run.ok) return unreadable(run.why)
	const records: StoredRecord[] = []
	let offset = 0
	for (const { position, commit, path } of files) {
		// each answer is `<id> <type> <size>`, the bytes and a newline; or `<asked> missing`
		const end = run.stdout.indexOf('\n', offset)
		const header = run.stdout.toString('utf8', offset, end)
		if (end === -1 || header.endsWith(' missing'))
			return unreadable(`git cat-file: ${commit}:${path} missing`)
		const [, type, size] = header.split(' ')
		if (type !== 'blob') return refused({ field: path, why: DAMAGE_WHYS.notFile })
		const start = end + 1
		offset = start + Number(size) + 1
		const content = contentOf(run.stdout.toString('utf8', start, offset - 1))
		if (content === undefined) return refused({ field: path, why: DAMAGE_WHYS.notJson })
		const why = misfitOf({ path, value: content.value, visibility })
		if (why !== undefined) return refused({ field: path, why })
		records.push({ position, path, value: content.value })
	}
	return { ok: true, records }
}

function contentOf(text: string): { value: unknown } | undefined {
	try {
		return { value: JSON.parse(text) as unknown }
	} catch {
		return undefined
	}
}

/** Why a file does not belong where it is: its path says its kind and id, its ref its visibility. */
function misfitOf(params: {
	path: string
	value: unknown
	visibility: ReadRefParams['visibility']
}): string | undefined {
	const { path, value, visibility } = params
	const [, kind, , id] = RECORD_PATH_PATTERN.exec(path) ?? []
	const held = isRecord(value) ? value : {}
	if (held.kind !== kind || held.id !== id) return DAMAGE_WHYS.otherPath
	return held.visibility === visibility ? undefined : DAMAGE_WHYS.otherVisibility
}

function linesOf(output: Buffer): string[] {
	return output.toString('utf8').split('\n').filter(Boolean)
}

function refused(fault: RecordFault): { ok: false; faults: readonly RecordFault[] } {
	return { ok: false, faults: [fault] }
}

/** A git read that failed; `why` names the command. */
function unreadable(why: string): { ok: false; faults: readonly RecordFault[] } {
	return refused({ field: 'stream', why })
}
