/** A stream is read back in the order it was appended, whatever the person's git settings (R1-R2c). */
import { join } from 'node:path'

import {
	LOCAL_REF,
	STREAM,
	TIME,
	appendParamsOf,
	commitRecordByHand,
	composing,
	git,
	idOf,
	noteOf,
	pathOf,
	stampOf,
	temporaryRepository,
} from './__tests__/record-repository.ts'
import { appendRecord } from './append-record.ts'
import { readStream } from './read-stream.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FactoryRecord } from './records.types.ts'

function sharedOf(root: string) {
	return { root, stream: STREAM, visibility: 'shared' as const }
}

function storedOf(record: FactoryRecord, position: number) {
	return { position, path: pathOf(record), value: record }
}

const EARLIER = '2026-12-26T11:00:00.000Z'
const EARLIEST = '2026-12-26T10:00:00.000Z'

/** Three appends whose ids and times run backwards, and the records read back for them. */
function repositoryOfThree() {
	const root = temporaryRepository()
	const stamps = [stampOf(3, TIME), stampOf(2, EARLIER), stampOf(1, EARLIEST)]
	for (const stamp of stamps)
		appendRecord({ ...appendParamsOf(root), compose: composing({ stamp }) })
	const records = stamps.map(function readBack({ id, writtenAt }, position) {
		return storedOf({ ...noteOf(1), id, writtenAt }, position)
	})
	return { root, records }
}

describe('readStream', () => {
	afterEach(() => {
		vi.unstubAllEnvs()
	})

	it('R1: no ref → an empty stream', () => {
		const root = temporaryRepository()
		expect(readStream(sharedOf(root))).toEqual({ ok: true, records: [] })
	})

	it('R1: a ref of a longer name only → an empty stream', () => {
		const root = temporaryRepository()
		commitRecordByHand(root, noteOf(1), `refs/atelier/${STREAM}/deeper`)
		expect(readStream(sharedOf(root))).toEqual({ ok: true, records: [] })
	})

	it('R2: three appends with ids and times in reverse → the append order', () => {
		const { root, records } = repositoryOfThree()
		expect(readStream(sharedOf(root))).toEqual({ ok: true, records })
	})

	it('R2b: log and diff settings and a replace ref on the first commit → the same three records', () => {
		const { root, records } = repositoryOfThree()
		git(root, ['config', 'log.showRoot', 'false'])
		git(root, ['config', 'diff.renames', 'copies'])
		git(root, ['config', 'log.follow', 'true'])
		const first = git(root, ['rev-list', '--max-parents=0', `refs/atelier/${STREAM}`]).trim()
		git(root, ['replace', first, git(root, ['rev-parse', 'HEAD']).trim()])
		expect(readStream(sharedOf(root))).toEqual({ ok: true, records })
	})

	it('R2c: records that pass 1 MiB together → all of them', () => {
		const root = temporaryRepository()
		const records = Array.from({ length: 20 }, function large(_, position) {
			const record = noteOf(position + 1, { body: { title: 'a'.repeat(60_000) } })
			commitRecordByHand(root, record)
			return storedOf(record, position)
		})
		expect(readStream(sharedOf(root))).toEqual({ ok: true, records })
	})

	it('a local stream → read by its own visibility only', () => {
		const root = temporaryRepository()
		const record = noteOf(1, { kind: 'memo', visibility: 'local' })
		commitRecordByHand(root, record, LOCAL_REF)
		expect(readStream({ ...sharedOf(root), visibility: 'local' })).toEqual({
			ok: true,
			records: [storedOf(record, 0)],
		})
		expect(readStream(sharedOf(root))).toEqual({ ok: true, records: [] })
	})

	it('a record of an unknown kind at its own path → read', () => {
		const root = temporaryRepository()
		const record = noteOf(1, { kind: 'mystery' })
		commitRecordByHand(root, record)
		expect(readStream(sharedOf(root))).toEqual({ ok: true, records: [storedOf(record, 0)] })
	})

	it('the environment points git at another repository → the stream of root is read', () => {
		const root = temporaryRepository()
		const other = temporaryRepository()
		commitRecordByHand(root, noteOf(1))
		commitRecordByHand(other, noteOf(2))
		vi.stubEnv('GIT_DIR', join(other, '.git'))
		vi.stubEnv('GIT_OBJECT_DIRECTORY', join(other, '.git', 'objects'))
		expect(readStream(sharedOf(root))).toEqual({
			ok: true,
			records: [expect.objectContaining({ value: expect.objectContaining({ id: idOf(1) }) })],
		})
	})
})
