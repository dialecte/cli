/** Throwaway git repositories, test kinds and foreign commits for the tests of the record store. */
import { execFileSync } from 'node:child_process'
import {
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { composeRecord } from '../compose-record.ts'
import {
	NOTE_DRAFT,
	PRIVATE_REPOSITORIES,
	QUIET_CHECKS,
	REFERENCE_REF,
	TEST_KINDS,
	TEXT_REF,
	testKindSchemaOf,
} from './test-kinds.constants.ts'

import { onTestFinished, vi } from 'vitest'

import type { ComposeOnStream } from '../record-store.types.ts'
import type { FactoryRecord, KindRegistry, RecordStamp } from '../records.types.ts'

export const LOT = '0001-a-lot'
export const STREAM = `lots/${LOT}`
export const SHARED_REF = `refs/atelier/${STREAM}`
export const LOCAL_REF = `refs/atelier-local/${STREAM}`
export const TIME = '2026-12-26T12:00:00.000Z'

/**
 * Kinds of the store's own rows: one with the note's body kind aside, one of two subjects, one whose versions differ
 * in visibility, one with numbers.
 */
export const STORE_KINDS: KindRegistry = {
	...TEST_KINDS,
	tag: {
		1: testKindSchemaOf({
			kind: 'tag',
			version: 1,
			visibility: 'shared',
			body: {
				type: 'object',
				additionalProperties: false,
				properties: { title: TEXT_REF },
			},
		}),
	},
	wide: {
		1: {
			...testKindSchemaOf({
				kind: 'wide',
				version: 1,
				visibility: 'shared',
				body: { type: 'object', additionalProperties: false },
			}),
			properties: {
				kind: { const: 'wide' },
				kindVersion: { const: 1 },
				visibility: { const: 'shared' },
				subject: { type: 'object', properties: { kind: { enum: ['lot', 'feature'] } } },
				body: { type: 'object', additionalProperties: false },
			},
		},
	},
	rise: {
		1: testKindSchemaOf({
			kind: 'rise',
			version: 1,
			visibility: 'local',
			body: { type: 'object', additionalProperties: false },
		}),
		2: testKindSchemaOf({
			kind: 'rise',
			version: 2,
			visibility: 'shared',
			body: { type: 'object', additionalProperties: false },
		}),
	},
	cite: {
		1: testKindSchemaOf({
			kind: 'cite',
			version: 1,
			visibility: 'shared',
			body: {
				type: 'object',
				additionalProperties: false,
				properties: { link: REFERENCE_REF, title: TEXT_REF },
			},
		}),
	},
	count: {
		1: testKindSchemaOf({
			kind: 'count',
			version: 1,
			visibility: 'shared',
			body: {
				type: 'object',
				additionalProperties: false,
				properties: {
					n: { type: 'number' },
					list: { type: 'array', items: { type: 'number' } },
				},
			},
		}),
	},
}

/** The `n`th id of a row, in the form of a ULID. */
export function idOf(n: number): string {
	return `01MAS3HPG0${String(n).padStart(16, '0')}`
}

export function stampOf(n: number, writtenAt = TIME): RecordStamp {
	return { id: idOf(n), writtenAt }
}

/** A whole note record, as `composeRecord` makes it. */
export function noteOf(n: number, over: Record<string, unknown> = {}): FactoryRecord {
	return {
		envelope: 1,
		id: idOf(n),
		kind: 'note',
		kindVersion: 1,
		subject: { kind: 'lot', id: LOT },
		author: { actor: 'role:builder', via: null },
		writtenAt: TIME,
		parents: [],
		supersedes: [],
		visibility: 'shared',
		body: { title: 'A note' },
		...over,
	} as FactoryRecord
}

/** A compose answering the record given, whatever the stream holds. */
export function answering(record: unknown): ComposeOnStream {
	return function compose() {
		return { ok: true, record: record as FactoryRecord }
	}
}

export type ComposedParams = {
	stamp: RecordStamp
	kind?: string
	lot?: string
	registry?: KindRegistry
}

/** A compose as a caller writes it: the draft of a note or a memo through `composeRecord`. */
export function composing(params: ComposedParams): ComposeOnStream {
	const { stamp, kind = 'note', lot = LOT, registry = STORE_KINDS } = params
	return function compose() {
		return composeRecord({
			draft: { ...NOTE_DRAFT, stamp, kind, subject: { kind: 'lot', id: lot } },
			registry,
			checks: QUIET_CHECKS,
			repositories: PRIVATE_REPOSITORIES,
		})
	}
}

/** The variables that would point the helpers' git at another repository than the folder named. */
const POINTING = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY']

export function git(root: string, args: string[], env: NodeJS.ProcessEnv = {}): string {
	const cleared = Object.fromEntries(
		POINTING.map(function unset(name) {
			return [name, undefined]
		}),
	)
	return execFileSync('git', args, {
		cwd: root,
		encoding: 'utf8',
		stdio: ['pipe', 'pipe', 'pipe'],
		env: { ...process.env, ...cleared, ...env },
	})
}

export function temporaryFolder(): string {
	const folder = mkdtempSync(join(tmpdir(), 'dialecte-records-'))
	onTestFinished(function removeFolder() {
		rmSync(folder, { recursive: true, force: true })
	})
	return folder
}

/** A repository with one commit on `main`, removed when the test ends. */
export function temporaryRepository(): string {
	const root = temporaryFolder()
	// dialecte-allow raw-git-repository: the factory's tests may not import the helpers outside it; the identity follows
	git(root, ['init', '--quiet', '--initial-branch=main'])
	git(root, ['config', 'user.name', 'A Tester'])
	git(root, ['config', 'user.email', 'tester@invalid'])
	writeFileSync(join(root, 'file.txt'), 'a file\n')
	git(root, ['add', 'file.txt'])
	git(root, ['commit', '--quiet', '-m', 'first'])
	return root
}

export function atelierRefsOf(root: string): string {
	return git(root, [
		'for-each-ref',
		'--format=%(refname) %(objectname)',
		'refs/atelier',
		'refs/atelier-local',
	])
}

export function commitCountOf(root: string, ref = SHARED_REF): number {
	return Number(git(root, ['rev-list', '--count', ref]).trim())
}

export function filesOf(root: string, ref = SHARED_REF): string[] {
	return git(root, ['ls-tree', '-r', '--name-only', ref]).split('\n').filter(Boolean)
}

export function pathOf(record: { kind: string; id: string }): string {
	return `records/${record.kind}/${record.id.slice(0, 4)}/${record.id}.json`
}

/** Every file of the git folder outside the objects and the refs: a left temporary index shows here. */
export function gitFolderFilesOf(root: string): string[] {
	return filesUnder(join(root, '.git')).filter(function isOfTheFolder(file) {
		return !/^(objects|refs)\//.test(file)
	})
}

function filesUnder(folder: string, prefix = ''): string[] {
	return readdirSync(join(folder, prefix))
		.flatMap(function entry(name) {
			const path = prefix === '' ? name : `${prefix}/${name}`
			return lstatSync(join(folder, path)).isDirectory()
				? [`${path}/`, ...filesUnder(folder, path)]
				: [path]
		})
		.sort()
}

/** The bytes of each file a commit sets; `null` removes the file. */
export type ForeignFiles = Record<string, string | null>

/** A commit made by hand on `ref`, over its head (and `second`, a second parent); answers its id. */
export function commitByHand(params: {
	root: string
	ref?: string
	files: ForeignFiles
	second?: string
}): string {
	const { root, ref = SHARED_REF, files, second } = params
	const index = { GIT_INDEX_FILE: join(temporaryFolder(), 'index') }
	const head = git(root, ['for-each-ref', '--format=%(objectname)', ref]).trim()
	if (head !== '') git(root, ['read-tree', head], index)
	for (const [path, content] of Object.entries(files)) {
		if (content === null) {
			git(root, ['update-index', '--force-remove', path], index)
			continue
		}
		const source = join(temporaryFolder(), 'content')
		writeFileSync(source, content)
		const blob = git(root, ['hash-object', '-w', '--no-filters', source]).trim()
		git(root, ['update-index', '--add', '--cacheinfo', `100644,${blob},${path}`], index)
	}
	const tree = git(root, ['write-tree'], index).trim()
	const parents = [head, second ?? ''].filter(Boolean).flatMap(function parent(id) {
		return ['-p', id]
	})
	const commit = git(root, ['commit-tree', tree, ...parents, '-m', 'by hand']).trim()
	git(root, ['update-ref', ref, commit])
	return commit
}

/** A commit of nothing but a record, as a foreign writer of the same form would make it. */
export function commitRecordByHand(root: string, record: FactoryRecord, ref = SHARED_REF): string {
	return commitByHand({ root, ref, files: { [pathOf(record)]: `${JSON.stringify(record)}\n` } })
}

/** The file of the loose object `id`. */
export function looseObjectOf(root: string, id: string): string {
	return join(root, '.git', 'objects', id.slice(0, 2), id.slice(2))
}

export function writeRefFile(root: string, content: string, ref = SHARED_REF): void {
	mkdirSync(dirname(join(root, '.git', ref)), { recursive: true })
	writeFileSync(join(root, '.git', ref), content)
}

export function readRefFile(root: string, ref = SHARED_REF): string {
	return readFileSync(join(root, '.git', ref), 'utf8')
}

/** What every row of the append tests gives beside its compose. */
export function appendParamsOf(root: string) {
	return {
		root,
		stream: STREAM,
		kind: 'note',
		registry: STORE_KINDS,
		checks: QUIET_CHECKS,
		repositories: PRIVATE_REPOSITORIES,
	}
}

/**
 * A `git` of the test's own in front of the PATH, until the test unstubs its variables: `body` runs first, with the
 * real git in `$REAL`, then the real git unless the body ended the process.
 */
export function fakeGit(body: string): void {
	const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim()
	const folder = temporaryFolder()
	const script = `#!/bin/sh\nREAL='${real}'\n${body}\nexec "$REAL" "$@"\n`
	writeFileSync(join(folder, 'git'), script, { mode: 0o755 })
	vi.stubEnv('PATH', `${folder}:${process.env.PATH}`)
}

/** Every loose and packed object of the repository, as git counts them. */
export function objectCountOf(root: string): string {
	return git(root, ['count-objects', '-v'])
}
