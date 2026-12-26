/** An appended record is one commit on the ref its visibility and subject name (A1-A4b). */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	LOCAL_REF,
	LOT,
	SHARED_REF,
	TIME,
	answering,
	appendParamsOf,
	atelierRefsOf,
	commitCountOf,
	commitRecordByHand,
	fakeGit,
	composing,
	filesOf,
	git,
	gitFolderFilesOf,
	idOf,
	noteOf,
	stampOf,
	temporaryFolder,
	temporaryRepository,
} from './__tests__/record-repository.ts'
import { appendRecord } from './append-record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

const RECORD_PATH = `records/note/${idOf(1).slice(0, 4)}/${idOf(1)}.json`

/** The bytes of the first note: keys sorted, then one newline. */
const BYTES = `{"author":{"actor":"role:builder","via":null},"body":{"title":"A note"},"envelope":1,"id":"${idOf(1)}","kind":"note","kindVersion":1,"parents":[],"subject":{"id":"${LOT}","kind":"lot"},"supersedes":[],"visibility":"shared","writtenAt":"${TIME}"}\n`

/** The variables that point git somewhere else than the folder named: the cli's own list, and the store's more. */
function redirectingVariables(): string[] {
	const file = join(import.meta.dirname, '../../lib/git-environment.constants.ts')
	const declared = readFileSync(file, 'utf8').split('REPOSITORY_ENVIRONMENT_VARIABLES = [')[1]
	const listed = declared.split(']')[0].match(/'GIT_[A-Z_]+'/g) ?? []
	return [
		...listed.map((quoted) => quoted.slice(1, -1)),
		'GIT_REFERENCE_BACKEND',
		'GIT_NAMESPACE',
		'GIT_QUARANTINE_PATH',
		'GIT_CONFIG',
		'GIT_ATTR_SOURCE',
	]
}

/** The environment of every git call of one append, one block per call. */
function environmentsOfAnAppend(root: string): string[] {
	const log = join(temporaryFolder(), 'environments')
	fakeGit(`{ echo CALL; env | grep '^GIT_'; } >> "${log}"`)
	appendRecord(firstOf(root))
	vi.unstubAllEnvs()
	return readFileSync(log, 'utf8').split('CALL\n').slice(1)
}

/** The raw commit of `ref`, its tree line and parent lines left out. */
function signatureOf(root: string, ref: string): string {
	return git(root, ['cat-file', 'commit', ref]).replace(/^tree [0-9a-f]+\n/, '')
}

function expectedSignature(): string {
	const seconds = Date.parse(TIME) / 1000
	const who = `atelier <atelier@invalid> ${seconds} +0000`
	return `author ${who}\ncommitter ${who}\n\nrecord\n`
}

function firstOf(root: string) {
	return { ...appendParamsOf(root), compose: composing({ stamp: stampOf(1) }) }
}

/** What an append must leave as it was in a checkout. */
function checkoutOf(folder: string) {
	return {
		head: git(folder, ['rev-parse', 'HEAD']),
		branches: git(folder, ['for-each-ref', 'refs/heads']),
		index: git(folder, ['ls-files', '--stage']),
		status: git(folder, ['status', '--porcelain']),
		file: readFileSync(join(folder, 'file.txt'), 'utf8'),
	}
}

describe('appendRecord', () => {
	afterEach(() => {
		vi.unstubAllEnvs()
	})

	it('A1: a first shared record about a lot → one commit on the shared ref of the lot', () => {
		const root = temporaryRepository()
		expect(appendRecord(firstOf(root))).toEqual({
			ok: true,
			record: expect.objectContaining({ id: idOf(1), visibility: 'shared' }),
			ref: SHARED_REF,
		})
		expect(commitCountOf(root)).toBe(1)
		expect(filesOf(root)).toEqual([RECORD_PATH])
		expect(git(root, ['cat-file', 'blob', `${SHARED_REF}:${RECORD_PATH}`])).toBe(BYTES)
	})

	it('A1: a second record → a second commit over the first, both files kept', () => {
		const root = temporaryRepository()
		commitRecordByHand(root, noteOf(2))
		expect(appendRecord(firstOf(root)).ok).toBe(true)
		expect(commitCountOf(root)).toBe(2)
		expect(filesOf(root)).toHaveLength(2)
	})

	it('A1: an append → no file left in the git folder, only the ref and objects added', () => {
		const root = temporaryRepository()
		const before = gitFolderFilesOf(root)
		expect(appendRecord(firstOf(root)).ok).toBe(true)
		expect(gitFolderFilesOf(root)).toEqual(before)
	})

	it('a kind whose versions differ in visibility → the ref of its newest version', () => {
		const root = temporaryRepository()
		const record = noteOf(1, { kind: 'rise', kindVersion: 2, body: {} })
		expect(
			appendRecord({ ...appendParamsOf(root), kind: 'rise', compose: answering(record) }),
		).toEqual(expect.objectContaining({ ok: true, ref: SHARED_REF }))
		expect(atelierRefsOf(root)).toMatch(new RegExp(`^${SHARED_REF} [0-9a-f]+\n$`))
	})

	it('A2: a local record → the local ref of the lot, no shared ref', () => {
		const root = temporaryRepository()
		expect(
			appendRecord({
				...appendParamsOf(root),
				kind: 'memo',
				compose: composing({ stamp: stampOf(1), kind: 'memo' }),
			}),
		).toEqual(expect.objectContaining({ ok: true, ref: LOCAL_REF }))
		expect(atelierRefsOf(root)).toMatch(new RegExp(`^${LOCAL_REF} [0-9a-f]+\n$`))
	})

	it('A3: from a linked worktree, dirty and staged, with failing ref and index hooks → the ref, nothing else touched, no hook run', () => {
		const root = temporaryRepository()
		const worktree = join(temporaryFolder(), 'linked')
		git(root, ['worktree', 'add', '--quiet', '-b', 'side', worktree])
		writeFileSync(join(worktree, 'staged.txt'), 'staged\n')
		git(worktree, ['add', 'staged.txt'])
		writeFileSync(join(worktree, 'file.txt'), 'dirty\n')
		const marker = join(temporaryFolder(), 'ran')
		for (const hook of ['reference-transaction', 'post-index-change'])
			writeFileSync(join(root, '.git', 'hooks', hook), `#!/bin/sh\n: > "${marker}"\nexit 1\n`, {
				mode: 0o755,
			})
		const before = [checkoutOf(root), checkoutOf(worktree)]
		rmSync(marker, { force: true })
		expect(appendRecord(firstOf(worktree))).toEqual(
			expect.objectContaining({ ok: true, ref: SHARED_REF }),
		)
		expect(existsSync(marker)).toBe(false)
		expect([checkoutOf(root), checkoutOf(worktree)]).toEqual(before)
		expect(filesOf(root)).toEqual([RECORD_PATH])
	})

	it('A4: no identity set, signing asked, a zone other than UTC → by atelier, at writtenAt +0000, unsigned', () => {
		const root = temporaryRepository()
		git(root, ['config', '--unset', 'user.name'])
		git(root, ['config', '--unset', 'user.email'])
		git(root, ['config', 'commit.gpgsign', 'true'])
		git(root, ['config', 'gpg.program', 'false'])
		git(root, ['config', 'i18n.commitEncoding', 'ISO-8859-1'])
		const emptyConfig = join(temporaryFolder(), 'gitconfig')
		writeFileSync(emptyConfig, '')
		vi.stubEnv('GIT_CONFIG_GLOBAL', emptyConfig)
		vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1')
		vi.stubEnv('TZ', 'Asia/Tokyo')
		vi.stubEnv('GIT_AUTHOR_NAME', 'A Person')
		vi.stubEnv('GIT_COMMITTER_EMAIL', 'person@invalid')
		expect(appendRecord(firstOf(root)).ok).toBe(true)
		expect(signatureOf(root, SHARED_REF)).toBe(expectedSignature())
	})

	it('A4b: the environment points git at another repository → the ref is made in root, the other unchanged', () => {
		const root = temporaryRepository()
		const other = temporaryRepository()
		const before = [gitFolderFilesOf(other), git(other, ['count-objects', '-v'])]
		vi.stubEnv('GIT_DIR', join(other, '.git'))
		vi.stubEnv('GIT_INDEX_FILE', join(other, '.git', 'index'))
		vi.stubEnv('GIT_OBJECT_DIRECTORY', join(other, '.git', 'objects'))
		expect(appendRecord(firstOf(root)).ok).toBe(true)
		vi.unstubAllEnvs()
		expect(filesOf(root)).toEqual([RECORD_PATH])
		expect(atelierRefsOf(other)).toBe('')
		expect([gitFolderFilesOf(other), git(other, ['count-objects', '-v'])]).toEqual(before)
	})

	it('config hooks on the ref and the index, whatever their names → none runs, appended', () => {
		const root = temporaryRepository()
		commitRecordByHand(root, noteOf(2))
		const marker = join(temporaryFolder(), 'ran')
		for (const [name, event] of [
			['my.mark', 'reference-transaction'],
			['a=b', 'post-index-change'],
		]) {
			git(root, ['config', `hook.${name}.command`, `: > "${marker}"; exit 1`])
			git(root, ['config', `hook.${name}.event`, event])
		}
		rmSync(marker, { force: true })
		expect(appendRecord(firstOf(root)).ok).toBe(true)
		expect(existsSync(marker)).toBe(false)
	})

	it('the configured hooks cannot be listed → refused, no ref', () => {
		const root = temporaryRepository()
		fakeGit('case "$*" in *get-regexp*) echo broken >&2; exit 2 ;; esac')
		expect(appendRecord(firstOf(root))).toEqual({
			ok: false,
			faults: [{ field: 'ref', why: expect.stringContaining('git config') }],
		})
		expect(atelierRefsOf(root)).toBe('')
	})

	it('a file system monitor program set → not run', () => {
		const root = temporaryRepository()
		commitRecordByHand(root, noteOf(2))
		const folder = temporaryFolder()
		const marker = join(folder, 'ran')
		writeFileSync(join(folder, 'monitor'), `#!/bin/sh\n: > "${marker}"\nexit 1\n`, { mode: 0o755 })
		git(root, ['config', 'core.fsmonitor', join(folder, 'monitor')])
		rmSync(marker, { force: true })
		expect(appendRecord(firstOf(root)).ok).toBe(true)
		expect(existsSync(marker)).toBe(false)
	})

	it('every variable that points git elsewhere → none reaches a git call of the store', () => {
		const root = temporaryRepository()
		const names = redirectingVariables()
		for (const name of names) vi.stubEnv(name, 'bogus')
		const calls = environmentsOfAnAppend(root)
		const reached = names.filter((name) => calls.some((call) => call.includes(`${name}=bogus\n`)))
		expect(reached).toEqual([])
		expect(filesOf(root)).toEqual([RECORD_PATH])
	})

	it('every git call of the store → no lazy fetch of a missing object', () => {
		const calls = environmentsOfAnAppend(temporaryRepository())
		const fetching = calls.filter((call) => !call.includes('GIT_NO_LAZY_FETCH=1\n'))
		expect(calls.length).toBeGreaterThan(0)
		expect(fetching).toEqual([])
	})

	it('the swap is killed after it moved the ref → appended, once', () => {
		const root = temporaryRepository()
		fakeGit('case "$*" in *update-ref*) "$REAL" "$@"; kill -9 $$ ;; esac')
		expect(appendRecord(firstOf(root))).toEqual(
			expect.objectContaining({ ok: true, ref: SHARED_REF }),
		)
		expect(commitCountOf(root)).toBe(1)
	})
})
