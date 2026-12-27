/**
 * A record or a stream that does not fit is refused, and no ref is made or moved (A7, A8); a stream that is broken or
 * damaged takes no record (R4 by the writer, R5).
 */
import { chmodSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import {
	LOT,
	SHARED_REF,
	STORE_KINDS,
	TIME,
	answering,
	appendParamsOf,
	atelierRefsOf,
	commitByHand,
	commitCountOf,
	commitRecordByHand,
	composing,
	git,
	gitFolderFilesOf,
	idOf,
	looseObjectOf,
	noteOf,
	objectCountOf,
	pathOf,
	readRefFile,
	stampOf,
	temporaryFolder,
	temporaryRepository,
	writeRefFile,
} from './__tests__/record-repository.ts'
import { NOTE_V2_SCHEMA } from './__tests__/test-kinds.constants.ts'
import { appendRecord } from './append-record.ts'

import { describe, expect, it } from 'vitest'

import type { AppendRecordParams, ComposeOnStream } from './record-store.types.ts'
import type { FactoryRecord, RecordChecks, Repositories } from './records.types.ts'

const MOST_BYTES = 65_536

/** A note whose file, its newline included, holds exactly `bytes`. */
function noteOfSize(n: number, bytes: number, filler = 'a'): FactoryRecord {
	const empty = noteOf(n, { body: { title: '' } })
	const room = bytes - Buffer.byteLength(`${JSON.stringify(empty)}\n`)
	const width = Buffer.byteLength(filler)
	const title = filler.repeat(Math.floor(room / width)) + 'a'.repeat(room % width)
	return noteOf(n, { body: { title } })
}

function notAStreamName(stream: string): string {
	return `${stream} is not a stream name: lower-case letters, digits, '.', '_', '-' and '/' only`
}

/** A repository whose stream holds one good record. */
function repositoryWithARecord(): string {
	const root = temporaryRepository()
	commitRecordByHand(root, noteOf(1))
	return root
}

/** A compose that counts its calls. */
function counted(compose: ComposeOnStream) {
	const calls: number[] = []
	function composeAndCount(stream: readonly FactoryRecord[]) {
		calls.push(stream.length)
		return compose(stream)
	}
	return { composed: composeAndCount, calls }
}

type RefusalCase = {
	name: string
	over: Partial<AppendRecordParams>
	record: unknown
	field: string
	why?: string
}

const SPARSE = Array.from({ length: 2 })
delete SPARSE[0]
SPARSE[1] = 1

const refusals: RefusalCase[] = [
	{
		name: 'A7: a record of 64 KiB + 1',
		over: {},
		record: noteOfSize(2, MOST_BYTES + 1),
		field: 'record',
		why: '65536',
	},
	{
		name: 'A7: 64 KiB counted in bytes, not in characters',
		over: {},
		record: noteOfSize(2, MOST_BYTES + 1, 'é'),
		field: 'record',
		why: '65536',
	},
	{
		name: 'A7: a subject with no stream, its kind given one',
		over: { kind: 'wide', stream: `features/${LOT}` },
		record: noteOf(2, { kind: 'wide', subject: { kind: 'feature', id: LOT }, body: {} }),
		field: 'subject',
	},
	{
		name: 'a composed record of another subject',
		over: {},
		record: noteOf(2, { subject: { kind: 'lot', id: '0002-another' } }),
		field: 'subject',
	},
	{
		name: 'a composed record of another kind',
		over: {},
		record: noteOf(2, { kind: 'tag', body: {} }),
		field: 'kind',
	},
	{
		name: 'a composed record of another visibility',
		over: {},
		record: noteOf(2, { visibility: 'local' }),
		field: 'visibility',
	},
	{
		name: 'a composed record that breaks its schema',
		over: {},
		record: noteOf(2, { body: {} }),
		field: 'body.title',
	},
	{
		name: 'a NaN in a number, written as null',
		over: { kind: 'count' },
		record: noteOf(2, { kind: 'count', body: { n: Number.NaN } }),
		field: 'body.n',
	},
	{
		name: 'a hole in a list',
		over: { kind: 'count' },
		record: noteOf(2, { kind: 'count', body: { list: SPARSE } }),
		field: 'record',
		why: 'sparse',
	},
	{
		name: 'an id the stream holds already',
		over: {},
		record: noteOf(1),
		field: 'id',
		why: 'already in the stream',
	},
	{
		name: 'superseding an id the stream does not hold',
		over: {},
		record: noteOf(2, { supersedes: [idOf(9)] }),
		field: 'supersedes[0]',
		why: 'no record of the stream',
	},
]

describe('appendRecord refusals', () => {
	it.each(refusals)('$name → refused at $field, no ref moved', (refusal) => {
		const root = repositoryWithARecord()
		const before = [atelierRefsOf(root), gitFolderFilesOf(root)]
		expect(
			appendRecord({
				...appendParamsOf(root),
				...refusal.over,
				compose: answering(refusal.record),
			}),
		).toEqual({
			ok: false,
			faults: expect.arrayContaining([
				expect.objectContaining({
					field: refusal.field,
					why: expect.stringContaining(refusal.why ?? ''),
				}),
			]),
		})
		expect([atelierRefsOf(root), gitFolderFilesOf(root)]).toEqual(before)
	})

	it('A7: a record of exactly 64 KiB → appended', () => {
		const root = temporaryRepository()
		expect(
			appendRecord({
				...appendParamsOf(root),
				compose: answering(noteOfSize(2, MOST_BYTES)),
			}).ok,
		).toBe(true)
		expect(git(root, ['cat-file', '-s', `${SHARED_REF}:${pathOf(noteOf(2))}`]).trim()).toBe(
			String(MOST_BYTES),
		)
	})

	it('A7: a lot name git refuses → refused before compose, no ref made', () => {
		const root = temporaryRepository()
		const { composed, calls } = counted(composing({ stamp: stampOf(1), lot: '1-a..b' }))
		expect(
			appendRecord({
				...appendParamsOf(root),
				stream: 'lots/1-a..b',
				compose: composed,
			}),
		).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('1-a..b') }],
		})
		expect(calls).toEqual([])
		expect(atelierRefsOf(root)).toBe('')
	})

	it.each([
		{ name: 'S2: a capital in the lot name', lot: '0001-A-lot' },
		{ name: 'S3: a NUL byte in the lot name', lot: '0001-a\0-lot' },
	])('$name → refused at stream before compose, no ref made', ({ lot }) => {
		const root = temporaryRepository()
		const { composed, calls } = counted(composing({ stamp: stampOf(1), lot }))
		const stream = `lots/${lot}`
		let result: unknown
		expect(function append() {
			result = appendRecord({ ...appendParamsOf(root), stream, compose: composed })
		}).not.toThrow()
		expect(result).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: notAStreamName(stream) }],
		})
		expect(calls).toEqual([])
		expect(atelierRefsOf(root)).toBe('')
	})

	it('A7: compose answers faults → those faults, no ref made', () => {
		const root = temporaryRepository()
		const faults = [{ field: 'body.title', why: 'missing' }]
		expect(
			appendRecord({
				...appendParamsOf(root),
				compose: function refusing() {
					return { ok: false, faults }
				},
			}),
		).toEqual({ ok: false, faults })
		expect(atelierRefsOf(root)).toBe('')
	})

	it('A7: a folder that is no repository → refused, naming the read', () => {
		const root = temporaryFolder()
		const { composed, calls } = counted(composing({ stamp: stampOf(1) }))
		expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('not a git repository') }],
		})
		expect(calls).toEqual([])
		expect(readdirSync(root)).toEqual([])
	})

	it('an unknown kind → refused before anything is read', () => {
		const root = temporaryFolder()
		const { composed, calls } = counted(composing({ stamp: stampOf(1) }))
		expect(appendRecord({ ...appendParamsOf(root), kind: 'memento', compose: composed })).toEqual({
			ok: false,
			faults: [{ field: 'kind', why: 'unknown kind' }],
		})
		expect(calls).toEqual([])
	})

	it('the objects cannot be written → refused, no ref, no file left in the git folder', () => {
		const root = temporaryRepository()
		const before = gitFolderFilesOf(root)
		const objects = join(root, '.git', 'objects')
		const folders = [objects, ...readdirSync(objects).map((name) => join(objects, name))]
		for (const folder of folders) chmodSync(folder, 0o555)
		try {
			expect(
				appendRecord({ ...appendParamsOf(root), compose: composing({ stamp: stampOf(1) }) }),
			).toEqual({
				ok: false,
				faults: [{ field: 'ref', why: expect.stringContaining('git ') }],
			})
		} finally {
			for (const folder of folders) chmodSync(folder, 0o755)
		}
		expect(atelierRefsOf(root)).toBe('')
		expect(gitFolderFilesOf(root)).toEqual(before)
	})

	it('A8: the stream holds a newer kind version → upgrade the cli, nothing composed or written', () => {
		const root = temporaryRepository()
		commitRecordByHand(root, noteOf(1, { kindVersion: 2 }))
		const before = atelierRefsOf(root)
		const { composed, calls } = counted(composing({ stamp: stampOf(2) }))
		expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
			ok: false,
			faults: [expect.objectContaining({ why: expect.stringContaining('upgrade the cli') })],
		})
		expect(calls).toEqual([])
		expect(atelierRefsOf(root)).toBe(before)
	})

	it('A8: the stream holds a newer version of another kind → appended', () => {
		const root = temporaryRepository()
		commitRecordByHand(root, noteOf(1, { kind: 'tag', kindVersion: 2, body: {} }))
		expect(
			appendRecord({ ...appendParamsOf(root), compose: composing({ stamp: stampOf(2) }) }).ok,
		).toBe(true)
		expect(commitCountOf(root)).toBe(2)
	})

	it('R5: the stream is damaged by a changed file → refused as damaged, nothing composed or written', () => {
		const root = repositoryWithARecord()
		const commit = commitByHand({
			root,
			files: { [pathOf(noteOf(1))]: `${JSON.stringify(noteOf(1, { writtenAt: TIME }))} \n` },
		})
		const before = atelierRefsOf(root)
		const { composed, calls } = counted(composing({ stamp: stampOf(2) }))
		expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
			ok: false,
			faults: [{ field: commit, why: expect.stringContaining('damaged') }],
		})
		expect(calls).toEqual([])
		expect(atelierRefsOf(root)).toBe(before)
		expect(commitCountOf(root)).toBe(2)
	})

	it('R4: a ref file holding garbage → refused naming the read, the file left as it was', () => {
		const root = temporaryRepository()
		writeRefFile(root, 'garbage\n')
		const { composed, calls } = counted(composing({ stamp: stampOf(1) }))
		expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('for-each-ref') }],
		})
		expect(calls).toEqual([])
		expect(readRefFile(root)).toBe('garbage\n')
	})

	it('R4: a ref naming a missing commit → refused naming the read, nothing written', () => {
		const root = temporaryRepository()
		const missing = `${'1'.repeat(40)}\n`
		writeRefFile(root, missing)
		const { composed, calls } = counted(composing({ stamp: stampOf(1) }))
		expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('rev-list') }],
		})
		expect(calls).toEqual([])
		expect(readRefFile(root)).toBe(missing)
	})

	it('R4: a commit whose blob is missing → refused naming the read, nothing written', () => {
		const root = repositoryWithARecord()
		const blob = git(root, ['rev-parse', `${SHARED_REF}:${pathOf(noteOf(1))}`]).trim()
		rmSync(looseObjectOf(root, blob), { force: true })
		const before = atelierRefsOf(root)
		const { composed, calls } = counted(composing({ stamp: stampOf(2) }))
		expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('cat-file') }],
		})
		expect(calls).toEqual([])
		expect(atelierRefsOf(root)).toBe(before)
	})
})

/** A note record without `key`. */
function noteWithout(key: keyof FactoryRecord): unknown {
	const record: Record<string, unknown> = { ...noteOf(1) }
	delete record[key]
	return record
}

const misshapen = [
	{ name: 'an unknown key', record: noteOf(1, { extra: 'a' }), field: 'extra' },
	{
		name: 'an unknown key in its body',
		record: noteOf(1, { body: { title: 'A note', extra: 'a' } }),
		field: 'body.extra',
	},
	{ name: 'no subject', record: noteWithout('subject'), field: 'subject' },
	{ name: 'no supersedes', record: noteWithout('supersedes'), field: 'supersedes' },
]

const malformedAnswers = [
	{ name: 'nothing', answer: undefined },
	{ name: 'null', answer: null },
	{ name: 'no ok', answer: {} },
	{ name: 'ok with no record', answer: { ok: true } },
	{ name: 'ok with a null record', answer: { ok: true, record: null } },
	{ name: 'ok with a text for a record', answer: { ok: true, record: 'a note' } },
	{ name: 'refused with no faults', answer: { ok: false } },
	{ name: 'refused with an empty list of faults', answer: { ok: false, faults: [] } },
	{ name: 'refused with a text for faults', answer: { ok: false, faults: 'no' } },
	{ name: 'refused with a fault with no why', answer: { ok: false, faults: [{ field: 'a' }] } },
]

describe('appendRecord on a misshapen compose answer', () => {
	it.each(misshapen)('a composed record with $name → refused at $field, no ref', (row) => {
		const root = temporaryRepository()
		const before = gitFolderFilesOf(root)
		expect(appendRecord({ ...appendParamsOf(root), compose: answering(row.record) })).toEqual({
			ok: false,
			faults: expect.arrayContaining([expect.objectContaining({ field: row.field })]),
		})
		expect(atelierRefsOf(root)).toBe('')
		expect(gitFolderFilesOf(root)).toEqual(before)
	})

	it.each(malformedAnswers)('compose answers $name → refused, no ref', ({ answer }) => {
		const root = temporaryRepository()
		const compose = function malformed() {
			return answer
		} as unknown as ComposeOnStream
		expect(appendRecord({ ...appendParamsOf(root), compose })).toEqual({
			ok: false,
			faults: [{ field: 'compose', why: expect.stringContaining('not a composed record') }],
		})
		expect(atelierRefsOf(root)).toBe('')
	})
})

const LABELLING: RecordChecks = {
	text: (value) => (value.includes('forbidden') ? 'a label' : undefined),
	path: (value) => (value.includes('forbidden') ? 'a path label' : undefined),
}

const FAILING: RecordChecks = {
	text: () => {
		throw new Error('no list')
	},
	path: () => undefined,
}

const PUBLIC_REPOSITORIES: Repositories = { own: 'public', visibilityOf: () => undefined }

function linkOf(repositoryVisibility: 'public' | 'private') {
	return { record: idOf(9), repository: idOf(8), repositoryVisibility }
}

type UnfitCase = {
	name: string
	over: Partial<AppendRecordParams>
	record: FactoryRecord
	faults: { field: string; why: string }[]
}

const unfit: UnfitCase[] = [
	{
		name: 'a labelled text',
		over: { checks: LABELLING },
		record: noteOf(1, { body: { title: 'forbidden' } }),
		faults: [{ field: 'body.title', why: 'public text: a label' }],
	},
	{
		name: 'a labelled path',
		over: { checks: LABELLING },
		record: noteOf(1, {
			body: { title: 'A note', items: [{ text: 'there', at: 'src/forbidden.ts' }] },
		}),
		faults: [{ field: 'body.items[0].at', why: 'public text: a path label' }],
	},
	{
		name: 'a check that throws',
		over: { checks: FAILING },
		record: noteOf(1),
		faults: [{ field: 'body.title', why: 'not checked: the check failed' }],
	},
	{
		name: 'an untrue declared word',
		over: { kind: 'link' },
		record: noteOf(1, { kind: 'link', body: { link: linkOf('public') } }),
		faults: [
			{
				field: 'body.link.repositoryVisibility',
				why: 'not what the target repository declares (private when not known)',
			},
		],
	},
	{
		name: 'a refused reference beside a labelled text',
		over: { kind: 'cite', checks: LABELLING, repositories: PUBLIC_REPOSITORIES },
		record: noteOf(1, { kind: 'cite', body: { link: linkOf('private'), title: 'forbidden' } }),
		faults: [
			{ field: 'body.title', why: 'public text: a label' },
			{
				field: 'body.link.repository',
				why: 'a repository not known public cannot be referred to from one not declared private',
			},
		],
	},
]

const impossibleTimes = [
	{ writtenAt: '2026-13-45T25:00:00.000Z' },
	{ writtenAt: '2026-02-30T00:00:00.000Z' },
]

/** A ref that names something else than a commit, or nothing git can tell. */
const brokenRefs = [
	{
		name: 'naming a blob',
		why: 'not a commit',
		broken: (root: string) => {
			const blob = git(root, ['rev-parse', 'HEAD:file.txt']).trim()
			git(root, ['update-ref', SHARED_REF, blob])
		},
	},
	{
		name: 'naming a tag',
		why: 'not a commit',
		broken: (root: string) => {
			commitRecordByHand(root, noteOf(1))
			git(root, ['tag', '-a', '-m', 'tag', 'held', SHARED_REF])
			git(root, ['update-ref', SHARED_REF, git(root, ['rev-parse', 'refs/tags/held']).trim()])
		},
	},
	{
		name: 'symbolic and dangling',
		why: 'symbolic',
		broken: (root: string) => {
			git(root, ['symbolic-ref', SHARED_REF, 'refs/heads/nope'])
		},
	},
]

/** Nothing of the record is left: no object, no ref, no temporary index. */
function writtenOf(root: string) {
	return [atelierRefsOf(root), objectCountOf(root), gitFolderFilesOf(root)]
}

describe('appendRecord on a record or a ref it may not write', () => {
	it.each(unfit)('a composed record with $name → refused, no object, no ref', (row) => {
		const root = temporaryRepository()
		const before = writtenOf(root)
		expect(
			appendRecord({ ...appendParamsOf(root), ...row.over, compose: answering(row.record) }),
		).toEqual({ ok: false, faults: expect.arrayContaining(row.faults) })
		expect(writtenOf(root)).toEqual(before)
	})

	it('a composed record of an older kind version → refused at kindVersion, no object, no ref', () => {
		const root = temporaryRepository()
		const before = writtenOf(root)
		const registry = { note: { 1: STORE_KINDS.note[1], 2: NOTE_V2_SCHEMA } }
		expect(
			appendRecord({ ...appendParamsOf(root), registry, compose: answering(noteOf(1)) }),
		).toEqual({
			ok: false,
			faults: [{ field: 'kindVersion', why: expect.stringContaining('newest') }],
		})
		expect(writtenOf(root)).toEqual(before)
	})

	it.each(impossibleTimes)(
		'writtenAt $writtenAt, no date → refused at writtenAt, no object',
		({ writtenAt }) => {
			const root = temporaryRepository()
			const before = writtenOf(root)
			const compose = answering(noteOf(1, { writtenAt }))
			expect(appendRecord({ ...appendParamsOf(root), compose })).toEqual({
				ok: false,
				faults: [{ field: 'writtenAt', why: expect.any(String) }],
			})
			expect(writtenOf(root)).toEqual(before)
		},
	)

	it.each(brokenRefs)('R4: a ref $name → refused, nothing composed or written', (row) => {
		const root = temporaryRepository()
		row.broken(root)
		const before = objectCountOf(root)
		const { composed, calls } = counted(composing({ stamp: stampOf(2) }))
		expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining(row.why) }],
		})
		expect(calls).toEqual([])
		expect(objectCountOf(root)).toBe(before)
	})

	it('R4: an unreadable refs folder → refused, nothing composed or written', () => {
		const root = repositoryWithARecord()
		const folder = join(root, '.git', 'refs', 'atelier', 'lots')
		const { composed, calls } = counted(composing({ stamp: stampOf(2) }))
		chmodSync(folder, 0o000)
		try {
			expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
				ok: false,
				faults: [{ field: 'stream', why: expect.stringContaining('refs') }],
			})
		} finally {
			chmodSync(folder, 0o755)
		}
		expect(calls).toEqual([])
		expect(commitCountOf(root)).toBe(1)
	})
})
