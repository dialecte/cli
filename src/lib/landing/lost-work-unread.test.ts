/**
 * `readLostWork` when a read a removal rests on fails or reads damaged data (PRN-1 design, step 1): a damaged reflog
 * or ref store, and a failed holder or HEAD read, each answer unread with why, never fewer records nor holders. The
 * damage is made on the files; a read no content damage isolates is failed by a `git` on PATH.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { failGitReadsOf, unreadOf } from '../../../test/failing-git.ts'
import {
	commitDetached,
	commitThenReset,
	landingRepositoryOf,
	mergeOnOrigin,
} from '../../../test/landing-repository.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { LOST_WORK_TEXTS } from './lost-work.constants.ts'
import { readLostWork } from './lost-work.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingRepository } from '../../../test/landing-repository.types.ts'
import type { LostUnread, Removal } from './lost-work.types.ts'

/** The reflog line whose new id is `newId`, cut at 50 characters. */
function cutReflogLine(params: { file: string; newId: string }): void {
	const lines = readFileSync(params.file, 'utf8').split('\n')
	const cut = lines.map((line) => (line.slice(41, 81) === params.newId ? line.slice(0, 50) : line))
	writeFileSync(params.file, cut.join('\n'))
}

/** The reflog file replaced by a folder: git lists it with exit 0 all the same, and no read of the file answers. */
function folderInPlaceOf(file: string): void {
	rmSync(file)
	mkdirSync(file)
}

/** The ref of the lot's branch. */
function refOf(repository: LandingRepository): string {
	return `refs/heads/${repository.branch}`
}

/** The removal of the lot's branch alone. */
function branchRemoval(repository: LandingRepository): Removal {
	return { worktrees: [], branches: [repository.branch] }
}

afterEach(() => {
	vi.unstubAllEnvs()
})

describe('LOST_WORK_TEXTS', () => {
	it('words an unread read and an unlisted reflog entry', () => {
		expect(LOST_WORK_TEXTS).toMatchObject({
			unread: 'could not read {what}: {read}',
			reflogUnlisted:
				'could not read the reflog of {ref}: {count} entr(ies) git did not list in {file}',
		})
	})
})

describe('readLostWork: a damaged branch reflog', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('a line of the branch reflog cut -> unread, naming the ref and the file', () => {
		const repository = landingRepositoryOf()
		// merged by fast-forward: the tip is held, so the cut entry alone decides
		mergeOnOrigin({ repository, how: 'fast-forward' })
		const dropped = commitThenReset({
			worktree: repository.worktree,
			files: { 'src/dropped.ts': 'export const dropped = 1\n' },
		})
		const file = join(repository.root, '.git', 'logs', 'refs', 'heads', repository.branch)
		cutReflogLine({ file, newId: dropped })

		expect(
			readLostWork({ root: repository.root, removes: branchRemoval(repository), landedTips: [] }),
		).toEqual({
			unread: {
				why: `could not read the reflog of ${refOf(repository)}: 1 entr(ies) git did not list in ${file}`,
				kind: 'damaged',
			},
		})
	})

	it('a folder in place of the branch reflog -> unread, naming the ref and the path', () => {
		const repository = landingRepositoryOf()
		// merged by fast-forward: the tip is held, so the reflog alone decides
		mergeOnOrigin({ repository, how: 'fast-forward' })
		commitThenReset({
			worktree: repository.worktree,
			files: { 'src/dropped.ts': 'export const dropped = 1\n' },
		})
		const file = join(repository.root, '.git', 'logs', 'refs', 'heads', repository.branch)
		folderInPlaceOf(file)

		expect(
			readLostWork({ root: repository.root, removes: branchRemoval(repository), landedTips: [] }),
		).toEqual({
			unread: {
				why: `could not read the reflog of ${refOf(repository)}: ${file}`,
				kind: 'damaged',
			},
		})
	})
})

type DamagedStoreRow = {
	title: string
	damage: (repository: LandingRepository) => void
	what: (ref: string) => string
	read: (ref: string) => string
}

const DAMAGED_STORE_ROWS: DamagedStoreRow[] = [
	{
		title: 'a garbage line in packed-refs -> unread, naming the tip read',
		damage: (repository) => {
			git({ root: repository.root, args: ['pack-refs', '--all'] })
			const packed = join(repository.root, '.git', 'packed-refs')
			writeFileSync(packed, `${readFileSync(packed, 'utf8')}garbage line\n`)
		},
		what: (ref) => `the tip of ${ref}`,
		read: (ref) => `rev-parse --verify --quiet ${ref}^{commit}`,
	},
	{
		title: 'a ref file holding no id -> unread, naming the reflog read',
		damage: (repository) => {
			writeFileSync(join(repository.root, '.git', 'refs', 'heads', repository.branch), 'garbage\n')
		},
		what: (ref) => `the reflog of ${ref}`,
		read: (ref) => `reflog show --format=%H ${ref} --`,
	},
]

describe('readLostWork: a damaged ref store', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(DAMAGED_STORE_ROWS)('$title', ({ damage, what, read }) => {
		const repository = landingRepositoryOf()
		damage(repository)
		const ref = refOf(repository)

		expect(
			readLostWork({ root: repository.root, removes: branchRemoval(repository), landedTips: [] }),
		).toEqual({
			unread: {
				why: `could not read ${what(ref)}: git ${read(ref)} in ${repository.root}`,
				kind: 'failed',
			},
		})
	})
})

const HOLDER_ROWS: { title: string; pattern: string; what: string; read: string }[] = [
	{
		title: 'the holder refs fail to read -> unread, naming the read',
		pattern: 'for-each-ref --format=%(refname)',
		what: 'the holder refs',
		read: 'for-each-ref --format=%(refname) refs/heads/ refs/tags/ refs/remotes/',
	},
	{
		title: 'the holder reflogs fail to read -> unread, never fewer holders',
		pattern: 'log -g --format=%H',
		what: 'the holder reflogs',
		read: 'log -g --format=%H refs/heads/main --',
	},
	{
		title: 'the commits beyond the holders fail to read -> unread, naming the read, never a throw',
		pattern: 'rev-list --ignore-missing --stdin',
		what: 'the commits no holder reaches',
		read: 'rev-list --ignore-missing --stdin',
	},
	{
		title: 'the commits the holders reach fail to read -> unread, naming the read, never a throw',
		pattern: 'rev-list --ignore-missing --no-merges --stdin',
		what: 'the commits the holders reach',
		read: 'rev-list --ignore-missing --no-merges --stdin',
	},
]

describe('readLostWork: a failed holder read', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(HOLDER_ROWS)('$title', ({ pattern, what, read }) => {
		const repository = landingRepositoryOf()
		failGitReadsOf({ pattern })

		expect(
			readLostWork({ root: repository.root, removes: branchRemoval(repository), landedTips: [] }),
		).toEqual({
			unread: { why: `could not read ${what}: git ${read} in ${repository.root}`, kind: 'failed' },
		})
	})
})

type HeadRow = {
	title: string
	arrange: (params: { worktree: string; detached: string }) => LostUnread
}

const HEAD_ROWS: HeadRow[] = [
	{
		title: 'a line of the HEAD reflog cut -> unread, naming HEAD and the file',
		arrange: ({ worktree, detached }) => {
			const file = git({
				root: worktree,
				args: ['rev-parse', '--path-format=absolute', '--git-path', 'logs/HEAD'],
			}).trim()
			cutReflogLine({ file, newId: detached })
			return {
				why: `could not read the reflog of HEAD: 1 entr(ies) git did not list in ${file}`,
				kind: 'damaged',
			}
		},
	},
	{
		title: 'a folder in place of the HEAD reflog -> unread, naming HEAD and the path',
		arrange: ({ worktree }) => {
			const file = git({
				root: worktree,
				args: ['rev-parse', '--path-format=absolute', '--git-path', 'logs/HEAD'],
			}).trim()
			folderInPlaceOf(file)
			return { why: `could not read the reflog of HEAD: ${file}`, kind: 'damaged' }
		},
	},
	{
		title: 'the HEAD reflog fails to read -> unread, its reason as worded',
		arrange: ({ worktree }) => {
			failGitReadsOf({ pattern: 'reflog show --format=%H HEAD' })
			return {
				why: unreadOf({
					what: `the HEAD reflog of ${worktree}`,
					args: 'reflog show --format=%H HEAD --',
				}),
				kind: 'named',
			}
		},
	},
	{
		title: 'the HEAD fails to read -> unread, naming the read',
		arrange: ({ worktree }) => {
			failGitReadsOf({ pattern: 'rev-parse --verify --quiet HEAD^{commit}' })
			return {
				why: `could not read the HEAD of ${worktree}: git rev-parse --verify --quiet HEAD^{commit} in ${worktree}`,
				kind: 'failed',
			}
		},
	},
]

describe('readLostWork: a worktree HEAD read', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(HEAD_ROWS)('$title', ({ arrange }) => {
		const repository = landingRepositoryOf()
		const detached = commitDetached({
			worktree: repository.worktree,
			files: { 'src/detached.ts': 'export const detached = 1\n' },
			reattach: true,
		})
		const unread = arrange({ worktree: repository.worktree, detached })

		const removes = { worktrees: [repository.worktree], branches: [] }

		expect(readLostWork({ root: repository.root, removes, landedTips: [] })).toEqual({ unread })
	})
})
