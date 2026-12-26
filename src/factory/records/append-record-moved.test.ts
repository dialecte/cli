/** A stream that moved meanwhile is composed on again, and both records are kept (A5-A6, A9). */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	LOT,
	SHARED_REF,
	appendParamsOf,
	atelierRefsOf,
	commitCountOf,
	commitRecordByHand,
	composing,
	filesOf,
	gitFolderFilesOf,
	idOf,
	noteOf,
	pathOf,
	stampOf,
	temporaryRepository,
} from './__tests__/record-repository.ts'
import { appendRecord } from './append-record.ts'

import { describe, expect, it } from 'vitest'

import type { ComposeOnStream } from './record-store.types.ts'
import type { FactoryRecord } from './records.types.ts'

const LOCK = join('.git', `${SHARED_REF}.lock`)

function idsOf(records: readonly FactoryRecord[]): string[] {
	return records.map(function idOfRecord(record) {
		return record.id
	})
}

/** A compose that lets another writer append before it answers, on its `turns` first calls. */
function overtaken(params: { root: string; compose: ComposeOnStream; turns: number }) {
	const { root, compose, turns } = params
	const seen: string[][] = []
	function composeAndBeOvertaken(stream: readonly FactoryRecord[]) {
		seen.push(idsOf(stream))
		const turn = seen.length
		if (turn <= turns) commitRecordByHand(root, noteOf(100 + turn))
		return compose(stream)
	}
	return { composed: composeAndBeOvertaken, seen }
}

function lockRef(root: string): string {
	const lock = join(root, LOCK)
	mkdirSync(dirname(lock), { recursive: true })
	writeFileSync(lock, '')
	return lock
}

/** Another process that removes the file after `delay` ms; it answers when it has ended. */
function releaseShortly(file: string, delay: number): Promise<number | null> {
	const script = `setTimeout(() => require('node:fs').unlinkSync(process.argv[1]), Number(process.argv[2]))`
	const child = spawn(process.execPath, ['-e', script, file, String(delay)], { stdio: 'ignore' })
	return new Promise(function ended(resolve) {
		child.on('exit', resolve)
	})
}

function exitCodeOfWriter(root: string): Promise<number | null> {
	const script = join(import.meta.dirname, '__tests__', 'append-child.ts')
	const child = spawn(process.execPath, [script, root, LOT], { stdio: 'ignore' })
	return new Promise(function ended(resolve) {
		child.on('exit', resolve)
	})
}

describe('appendRecord on a stream that moves', () => {
	it('A5: another append between the read and the swap → both kept, composed again on the new stream, same id and time', () => {
		const root = temporaryRepository()
		const { composed, seen } = overtaken({
			root,
			compose: composing({ stamp: stampOf(1) }),
			turns: 1,
		})
		expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
			ok: true,
			record: expect.objectContaining({ id: idOf(1), writtenAt: stampOf(1).writtenAt }),
			ref: SHARED_REF,
		})
		expect(seen).toEqual([[], [idOf(101)]])
		expect(commitCountOf(root)).toBe(2)
		expect(filesOf(root)).toEqual([pathOf(noteOf(1)), pathOf(noteOf(101))])
	})

	it('A5b: compose answers another id at its second call → refused, only the other record written', () => {
		const root = temporaryRepository()
		let calls = 0
		const { composed } = overtaken({
			root,
			compose: function otherId(stream) {
				calls += 1
				return composing({ stamp: stampOf(calls) })(stream)
			},
			turns: 1,
		})
		expect(appendRecord({ ...appendParamsOf(root), compose: composed })).toEqual({
			ok: false,
			faults: [{ field: 'id', why: expect.stringContaining('another id') }],
		})
		expect(filesOf(root)).toEqual([pathOf(noteOf(101))])
	})

	it('A5c: the ref lock is held by another process for half a second → appended', async () => {
		const root = temporaryRepository()
		let released: Promise<number | null> = Promise.resolve(null)
		let lock = ''
		expect(
			appendRecord({
				...appendParamsOf(root),
				compose: function composeThenLock(stream) {
					lock = lockRef(root)
					released = releaseShortly(lock, 500)
					return composing({ stamp: stampOf(1) })(stream)
				},
			}).ok,
		).toBe(true)
		const code = await released
		expect(code).toBe(0)
		expect(existsSync(lock)).toBe(false)
		expect(commitCountOf(root)).toBe(1)
	})

	it('A5d: the ref lock stays → refused with git’s reason after one composing, nothing written', () => {
		const root = temporaryRepository()
		const before = gitFolderFilesOf(root)
		let calls = 0
		expect(
			appendRecord({
				...appendParamsOf(root),
				compose: function composeThenLock(stream) {
					calls += 1
					lockRef(root)
					return composing({ stamp: stampOf(1) })(stream)
				},
			}),
		).toEqual({
			ok: false,
			faults: [{ field: 'ref', why: expect.stringContaining('.lock') }],
		})
		expect(calls).toBe(1)
		expect(atelierRefsOf(root)).toBe('')
		expect(gitFolderFilesOf(root)).toEqual(before)
	})

	it.each([
		{
			name: 'A6: tries 3 and a ref that moves at every try → refused after 3',
			over: { tries: 3 },
			made: 3,
		},
		{
			name: 'A6: no tries given and a ref that always moves → refused after 30',
			over: {},
			made: 30,
		},
	])(
		'$name, naming the ref, the other records intact',
		({ over, made }) => {
			const root = temporaryRepository()
			const before = gitFolderFilesOf(root)
			const { composed, seen } = overtaken({
				root,
				compose: composing({ stamp: stampOf(1) }),
				turns: made,
			})
			const params = { ...appendParamsOf(root), compose: composed, ...over }
			expect(appendRecord(params)).toEqual({
				ok: false,
				faults: [{ field: 'ref', why: expect.stringContaining(SHARED_REF) }],
			})
			expect(seen).toHaveLength(made)
			expect(commitCountOf(root)).toBe(made)
			expect(filesOf(root)).not.toContain(pathOf(noteOf(1)))
			expect(gitFolderFilesOf(root)).toEqual(before)
		},
		120_000,
	)

	it('A9: four processes, five records each, on one stream → twenty records', async () => {
		const root = temporaryRepository()
		const codes = await Promise.all(
			[1, 2, 3, 4].map(function writer() {
				return exitCodeOfWriter(root)
			}),
		)
		expect(codes).toEqual([0, 0, 0, 0])
		expect(commitCountOf(root)).toBe(20)
		expect(filesOf(root)).toHaveLength(20)
	})
})
