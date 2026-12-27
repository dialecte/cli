/**
 * The readers a judgement is given: the shipped kinds, the judged file with its hash from one read or why it cannot
 * be judged, and the work tree of a folder.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { defaultRunnerDeps } from './runner-deps.ts'
import { judgementDepsOf } from './runner-judge-deps.ts'

import { describe, expect, it } from 'vitest'

import type { JudgementDeps } from '../factory/judgement/judgement.types.ts'

const SHIPPED = join(import.meta.dirname, '..', '..', 'kinds', 'design-facts.md')

/** What `read` answers on the deps of a call from `cwd`, or the throw as text. */
function readOf<Value>(params: { cwd: string; read(deps: JudgementDeps): Value }): Value | string {
	const { cwd, read } = params
	try {
		const deps = defaultRunnerDeps({ env: process.env, cwd, out: () => undefined })
		return read(judgementDepsOf({ cwd, deps }))
	} catch (error) {
		return String(error)
	}
}

function folderOf(): string {
	return realpathSync.native(temporaryFolder('dialecte-judge-'))
}

describe('judgementDepsOf: the deps of a call -> kept, with the shipped kinds', () => {
	it('the values of the call, unchanged', () => {
		const cwd = folderOf()
		const base = defaultRunnerDeps({ env: process.env, cwd, out: () => undefined })

		const read = readOf({
			cwd,
			read: () => judgementDepsOf({ cwd, deps: base }),
		})

		expect(read).toMatchObject({
			vocabulary: base.vocabulary,
			rows: base.rows,
			bounds: base.bounds,
			stateHome: base.stateHome,
			onInterrupt: base.onInterrupt,
			interrupted: base.interrupted,
		})
	})

	it('the kind names and the bytes of the shipped kind', () => {
		const read = readOf({
			cwd: folderOf(),
			read: (deps) => ({
				names: deps.kindNames(),
				bytes: deps.kindFile({ name: 'design-facts' })?.toString('utf8'),
			}),
		})

		expect(read).toEqual({ names: ['design-facts'], bytes: readFileSync(SHIPPED, 'utf8') })
	})

	it.each(['nope', '../README', '../kinds/design-facts', ''])(
		'the kind name %j -> no bytes',
		(name) => {
			const read = readOf({
				cwd: folderOf(),
				read: (deps) => ({ bytes: deps.kindFile({ name }) }),
			})

			expect(read).toEqual({ bytes: undefined })
		},
	)
})

describe('judgementDepsOf: a judged file -> its text and hash, or why it cannot be judged', () => {
	it.each<{ name: string; file: string }>([
		{ name: 'named from the current folder', file: 'plans/DESIGN-A.md' },
		{ name: 'named by its full path', file: '' },
	])('$name', ({ file }) => {
		const cwd = folderOf()
		writeFiles({ root: cwd, files: { 'plans/DESIGN-A.md': 'one\ntwo é\n' } })

		const read = readOf({
			cwd,
			read: (deps) => deps.subjectOf({ file: file || join(cwd, 'plans/DESIGN-A.md') }),
		})

		expect(read).toEqual({
			name: 'DESIGN-A.md',
			hash: createHash('sha256').update('one\ntwo é\n').digest('hex'),
			text: 'one\ntwo é\n',
		})
	})

	it.each<{ name: string; arrange(path: string): void; why: string }>([
		{ name: 'no such file', arrange: () => undefined, why: 'it cannot be read' },
		{ name: 'a folder', arrange: (path) => void mkdirSync(path), why: 'it cannot be read' },
		{ name: 'an empty file', arrange: (path) => writeFileSync(path, ''), why: 'it is empty' },
		{
			name: 'a zero byte',
			arrange: (path) => writeFileSync(path, 'a\0b'),
			why: 'it is not a text file',
		},
		{
			name: 'bytes that are no UTF-8',
			arrange: (path) => writeFileSync(path, Buffer.from([0x61, 0xff, 0xfe])),
			why: 'it is not a text file',
		},
		{
			name: '400 001 bytes',
			arrange: (path) => writeFileSync(path, Buffer.alloc(400_001, 'a')),
			why: 'it is over 400000 bytes',
		},
	])('$name -> refused', ({ arrange, why }) => {
		const cwd = folderOf()
		arrange(join(cwd, 'A.md'))

		expect(readOf({ cwd, read: (deps) => deps.subjectOf({ file: 'A.md' }) })).toEqual({ why })
	})

	it('400 000 bytes -> read', () => {
		const cwd = folderOf()
		writeFileSync(join(cwd, 'A.md'), Buffer.alloc(400_000, 'a'))

		expect(readOf({ cwd, read: (deps) => deps.subjectOf({ file: 'A.md' }) })).toMatchObject({
			name: 'A.md',
		})
	})
})

describe(
	'judgementDepsOf: a folder -> its work tree, head and local changes',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; files: Readonly<Record<string, string>>; changed: boolean }>([
			{ name: 'a clean tree', files: {}, changed: false },
			{ name: 'a file not yet added', files: { 'src/new.ts': 'x\n' }, changed: true },
			{ name: 'a tracked file modified', files: { 'README.md': 'changed\n' }, changed: true },
		])('$name, asked from a folder inside it', ({ files, changed }) => {
			const root = realpathSync.native(
				initializeRepository({ root: join(folderOf(), 'repository') }),
			)
			mkdirSync(join(root, 'src'))
			writeFiles({ root, files })
			const head = git({ root, args: ['rev-parse', 'HEAD'] }).trim()

			const read = readOf({ cwd: root, read: (deps) => deps.treeOf({ cwd: join(root, 'src') }) })

			expect(read).toEqual({ root, head, changed })
		})

		it('a folder in no work tree -> undefined', () => {
			const cwd = folderOf()

			expect(readOf({ cwd, read: (deps) => ({ tree: deps.treeOf({ cwd }) }) })).toEqual({
				tree: undefined,
			})
		})
	},
)
