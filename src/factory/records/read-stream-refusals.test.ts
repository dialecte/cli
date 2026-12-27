/**
 * A history that is not append-only or a file that is not its record is refused whole (R3); a broken ref or a git read
 * that fails is refused, never an empty stream (R4).
 */
import { chmodSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import {
	LOCAL_REF,
	SHARED_REF,
	STREAM,
	commitByHand,
	commitRecordByHand,
	git,
	looseObjectOf,
	noteOf,
	pathOf,
	temporaryFolder,
	temporaryRepository,
	writeRefFile,
} from './__tests__/record-repository.ts'
import { readStream } from './read-stream.ts'

import { describe, expect, it } from 'vitest'

const FIRST = noteOf(1)
const SECOND = noteOf(2)

function fileOf(record: unknown): string {
	return `${JSON.stringify(record)}\n`
}

function sharedOf(root: string) {
	return { root, stream: STREAM, visibility: 'shared' as const }
}

function notAStreamName(stream: string): string {
	return `${stream} is not a stream name: lower-case letters, digits, '.', '_', '-' and '/' only`
}

/** A repository whose stream holds one good record. */
function repositoryWithARecord(): string {
	const root = temporaryRepository()
	commitRecordByHand(root, FIRST)
	return root
}

type DamageCase = {
	name: string
	files: Record<string, string | null>
	/** The file named; none names the commit. */
	file?: string
}

const damages: DamageCase[] = [
	{ name: 'a commit changing a file', files: { [pathOf(FIRST)]: fileOf({ ...FIRST, a: 1 }) } },
	{
		name: 'a commit deleting a file, with one added',
		files: { [pathOf(FIRST)]: null, [pathOf(SECOND)]: fileOf(SECOND) },
	},
	{ name: 'a commit adding nothing', files: {} },
	{ name: 'a commit adding README', files: { README: 'read me\n' }, file: 'README' },
	{
		name: 'a file that is not JSON',
		files: { [pathOf(SECOND)]: 'not json\n' },
		file: pathOf(SECOND),
	},
	{
		name: 'a path of another id',
		files: { [pathOf(SECOND)]: fileOf(noteOf(3)) },
		file: pathOf(SECOND),
	},
	{
		name: 'a path of another kind',
		files: { [pathOf({ ...SECOND, kind: 'memo' })]: fileOf(SECOND) },
		file: pathOf({ ...SECOND, kind: 'memo' }),
	},
	{
		name: 'a path of an unknown kind',
		files: { [pathOf({ ...SECOND, kind: 'mystery' })]: fileOf(SECOND) },
		file: pathOf({ ...SECOND, kind: 'mystery' }),
	},
	{
		name: 'a content of an unknown kind at the path of another',
		files: { [pathOf(SECOND)]: fileOf({ ...SECOND, kind: 'mystery' }) },
		file: pathOf(SECOND),
	},
	{
		name: 'a local record on the shared ref',
		files: { [pathOf(SECOND)]: fileOf({ ...SECOND, visibility: 'local' }) },
		file: pathOf(SECOND),
	},
]

describe('readStream refusals', () => {
	it.each(damages)('R3: $name → refused as damaged', (damage) => {
		const root = repositoryWithARecord()
		const commit = commitByHand({ root, files: damage.files })
		expect(readStream(sharedOf(root))).toEqual({
			ok: false,
			faults: [{ field: damage.file ?? commit, why: expect.stringContaining('damaged') }],
		})
	})

	it.each([
		{ name: 'S1: another case of a stream that holds a record', stream: 'lots/0001-A-lot' },
		{ name: 'S3: a NUL byte in the stream name', stream: 'lots/0001-a\0-lot' },
	])('$name → refused at stream, never empty', ({ stream }) => {
		const root = repositoryWithARecord()
		let result: unknown
		expect(function read() {
			result = readStream({ ...sharedOf(root), stream })
		}).not.toThrow()
		expect(result).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: notAStreamName(stream) }],
		})
	})

	it('R3: a commit with two parents → refused as damaged', () => {
		const root = repositoryWithARecord()
		const second = git(root, ['rev-parse', 'HEAD']).trim()
		const commit = commitByHand({ root, files: { [pathOf(SECOND)]: fileOf(SECOND) }, second })
		expect(readStream(sharedOf(root))).toEqual({
			ok: false,
			faults: [{ field: commit, why: expect.stringContaining('damaged') }],
		})
	})

	it('R3: a shared record on the local ref → refused as damaged', () => {
		const root = temporaryRepository()
		commitRecordByHand(root, FIRST, LOCAL_REF)
		expect(readStream({ ...sharedOf(root), visibility: 'local' })).toEqual({
			ok: false,
			faults: [{ field: pathOf(FIRST), why: expect.stringContaining('damaged') }],
		})
	})

	it('R4: a ref file holding garbage → refused naming the read', () => {
		const root = temporaryRepository()
		writeRefFile(root, 'garbage\n')
		expect(readStream(sharedOf(root))).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('for-each-ref') }],
		})
	})

	it('R4: a ref naming a missing commit → refused naming the read', () => {
		const root = temporaryRepository()
		writeRefFile(root, `${'1'.repeat(40)}\n`)
		expect(readStream(sharedOf(root))).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('rev-list') }],
		})
	})

	it('R4: a commit whose blob is missing → refused naming the read', () => {
		const root = repositoryWithARecord()
		const blob = git(root, ['rev-parse', `${SHARED_REF}:${pathOf(FIRST)}`]).trim()
		rmSync(looseObjectOf(root, blob), { force: true })
		expect(readStream(sharedOf(root))).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('cat-file') }],
		})
	})

	it('R4: a folder that is no repository → refused, not an empty stream', () => {
		const root = temporaryFolder()
		expect(readStream(sharedOf(root))).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('not a git repository') }],
		})
	})

	it('R4: a ref naming a blob → refused, not an empty stream', () => {
		const root = temporaryRepository()
		git(root, ['update-ref', SHARED_REF, git(root, ['rev-parse', 'HEAD:file.txt']).trim()])
		expect(readStream(sharedOf(root))).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('not a commit') }],
		})
	})

	it('R4: a ref naming a tag → refused, not read through', () => {
		const root = repositoryWithARecord()
		git(root, ['tag', '-a', '-m', 'tag', 'held', SHARED_REF])
		git(root, ['update-ref', SHARED_REF, git(root, ['rev-parse', 'refs/tags/held']).trim()])
		expect(readStream(sharedOf(root))).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('not a commit') }],
		})
	})

	it('R4: a symbolic ref naming no branch → refused, not an empty stream', () => {
		const root = temporaryRepository()
		git(root, ['symbolic-ref', SHARED_REF, 'refs/heads/nope'])
		expect(readStream(sharedOf(root))).toEqual({
			ok: false,
			faults: [{ field: 'stream', why: expect.stringContaining('symbolic') }],
		})
	})

	it('R4: an unreadable refs folder → refused, not an empty stream', () => {
		const root = repositoryWithARecord()
		const folder = join(root, '.git', 'refs', 'atelier', 'lots')
		chmodSync(folder, 0o000)
		try {
			expect(readStream(sharedOf(root))).toEqual({
				ok: false,
				faults: [{ field: 'stream', why: expect.stringContaining('refs') }],
			})
		} finally {
			chmodSync(folder, 0o755)
		}
	})
})
