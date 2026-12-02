/**
 * The landed view of a lot (design 2.3): `landing.json`'s pushed head with the CI evidence of that head and the heads
 * `approvals.jsonl` holds, read from the lot folder alone; the heads a person approved; the worktree's HEAD read from
 * git's own files (a detached sha, a loose ref or a packed one), no process started.
 */
import { join } from 'node:path'

import { landingRepository } from '../../../test/land-lot.ts'
import { git, temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { approvedHeads } from './approved-heads.ts'
import { CI_RECORD_FILE } from './ci-record.constants.ts'
import { readLandedView, worktreeHeadFromFiles } from './landed-view.ts'

import { describe, expect, it } from 'vitest'

import type { CiRecord } from './ci-record.types.ts'

const LANDED = 'a'.repeat(40)
const NEWER = 'b'.repeat(40)
const OTHER = 'c'.repeat(40)

const LANDING = JSON.stringify({
	schema: 1,
	number: 7,
	url: 'https://host.test/pull/7',
	branch: 'feat/x',
	head: LANDED,
	at: '',
})

/** A line of `ci.jsonl` for change request `number` at `head` in `state`. */
function ciLine(params: { number?: number; head: string; state: CiRecord['state'] }): string {
	const record: CiRecord = {
		schema: 1,
		at: '2026-11-27T10:00:00.000Z',
		by: 'review',
		number: params.number ?? 7,
		head: params.head,
		state: params.state,
		checks: [{ name: 'ci-ok', outcome: params.state === 'green' ? 'passed' : 'pending' }],
	}
	return `${JSON.stringify(record)}\n`
}

/** An approval line as `lot approve` writes it. */
function approvalLine(params: { head: string; number?: number }): string {
	const { head, number = 7 } = params
	return `${JSON.stringify({ schema: 1, at: '', by: 'person-a', number, head })}\n`
}

/** A lot folder holding the files given. */
function folderWith(files: Record<string, string>): string {
	const root = temporaryFolder('dialecte-landed-view-')
	writeFiles({ root, files })
	return root
}

/** What a case compares of a view: its head, whether its evidence is green, the approved heads sorted. */
function shapeOf(
	view: ReturnType<typeof readLandedView>,
): { head: string; green: boolean | undefined; approved: string[] } | undefined {
	return view === undefined
		? undefined
		: { head: view.head, green: view.ci?.green, approved: [...view.approvedHeads].sort() }
}

describe('readLandedView', () => {
	it.each<{
		name: string
		files: Record<string, string>
		expected: { head: string; green: boolean | undefined; approved: string[] }
	}>([
		{
			name: 'the landing only → its head, no evidence, no approval',
			files: { 'landing.json': LANDING },
			expected: { head: LANDED, green: undefined, approved: [] },
		},
		{
			name: 'a green read of the landed head → green evidence',
			files: {
				'landing.json': LANDING,
				[CI_RECORD_FILE]: ciLine({ head: LANDED, state: 'green' }),
			},
			expected: { head: LANDED, green: true, approved: [] },
		},
		{
			name: 'a pending read of the landed head after a green one → the newest, not green',
			files: {
				'landing.json': LANDING,
				[CI_RECORD_FILE]:
					ciLine({ head: LANDED, state: 'green' }) + ciLine({ head: LANDED, state: 'pending' }),
			},
			expected: { head: LANDED, green: false, approved: [] },
		},
		{
			name: 'a green read of another head → no evidence for the landed head',
			files: { 'landing.json': LANDING, [CI_RECORD_FILE]: ciLine({ head: NEWER, state: 'green' }) },
			expected: { head: LANDED, green: undefined, approved: [] },
		},
		{
			name: 'a green read of another change request → no evidence',
			files: {
				'landing.json': LANDING,
				[CI_RECORD_FILE]: ciLine({ number: 8, head: LANDED, state: 'green' }),
			},
			expected: { head: LANDED, green: undefined, approved: [] },
		},
		{
			name: 'approvals of two heads of the landing’s change request, one of another → the two in approvedHeads',
			files: {
				'landing.json': LANDING,
				[STORE_FILES.approvals]:
					approvalLine({ head: OTHER }) +
					approvalLine({ head: LANDED }) +
					approvalLine({ head: NEWER, number: 8 }),
			},
			expected: { head: LANDED, green: undefined, approved: [OTHER, LANDED] },
		},
	])('$name', ({ files, expected }) => {
		expect(shapeOf(readLandedView({ lotFolder: folderWith(files) }))).toEqual({
			...expected,
			approved: expected.approved.sort(),
		})
	})

	it.each<{ name: string; files: Record<string, string> }>([
		{
			name: 'no landing.json → no view',
			files: { [CI_RECORD_FILE]: ciLine({ head: LANDED, state: 'green' }) },
		},
		{
			name: 'a landing.json that holds no change request → no view',
			files: { 'landing.json': JSON.stringify({ schema: 1, head: LANDED }) },
		},
	])('$name', ({ files }) => {
		expect(readLandedView({ lotFolder: folderWith(files) })).toBeUndefined()
	})
})

describe('approvedHeads', () => {
	it.each<{ name: string; files: Record<string, string>; heads: string[] }>([
		{ name: 'no approvals.jsonl → none', files: {}, heads: [] },
		{
			name: 'two approvals of one head and one of another → each head once',
			files: {
				[STORE_FILES.approvals]:
					approvalLine({ head: LANDED }) +
					approvalLine({ head: LANDED }) +
					approvalLine({ head: NEWER }),
			},
			heads: [LANDED, NEWER].sort(),
		},
		{
			name: 'a line that is no approval is left out',
			files: {
				[STORE_FILES.approvals]: `not json\n${approvalLine({ head: LANDED })}{"schema":1}\n`,
			},
			heads: [LANDED],
		},
		{
			name: 'another change request’s approval of the same head, and of another head → not counted',
			files: {
				[STORE_FILES.approvals]:
					approvalLine({ head: LANDED, number: 8 }) +
					approvalLine({ head: OTHER, number: 8 }) +
					approvalLine({ head: NEWER }),
			},
			heads: [NEWER],
		},
	])('$name', ({ files, heads }) => {
		expect([...approvedHeads({ lotFolder: folderWith(files), number: 7 })].sort()).toEqual(heads)
	})
})

/**
 * A linked worktree as git lays it out: `<root>/lot/.git` naming `<root>/repo/.git/worktrees/lot` (its `HEAD`, its
 * `commondir` pointing at the repository's git folder), with the files given in the git folder and in the common one.
 */
function linkedWorktreeWith(params: {
	head: string
	gitFolderFiles?: Record<string, string>
	commonFiles?: Record<string, string>
}): string {
	const root = temporaryFolder('dialecte-worktree-head-')
	const common = join(root, 'repo', '.git')
	const gitFolder = join(common, 'worktrees', 'lot')
	const worktree = join(root, 'lot')
	writeFiles({
		root: worktree,
		files: { '.git': `gitdir: ${gitFolder}\n` },
	})
	writeFiles({
		root: gitFolder,
		files: { HEAD: `${params.head}\n`, commondir: '../..\n', ...params.gitFolderFiles },
	})
	writeFiles({ root: common, files: params.commonFiles ?? {} })
	return worktree
}

/** The commit git reports for the worktree. */
function headOfWorktree(worktree: string): string {
	return git({ root: worktree, args: ['rev-parse', 'HEAD'] }).trim()
}

describe('worktreeHeadFromFiles', () => {
	it.each<{ name: string; worktree: () => string; head: string | undefined }>([
		{
			name: 'a detached HEAD → its sha',
			worktree: () => linkedWorktreeWith({ head: LANDED }),
			head: LANDED,
		},
		{
			name: 'a branch whose ref is loose in the common folder → that sha',
			worktree: () =>
				linkedWorktreeWith({
					head: 'ref: refs/heads/feat/x',
					commonFiles: { 'refs/heads/feat/x': `${NEWER}\n` },
				}),
			head: NEWER,
		},
		{
			name: 'a ref loose in the worktree’s own git folder and in the common one → the git folder’s',
			worktree: () =>
				linkedWorktreeWith({
					head: 'ref: refs/heads/feat/x',
					gitFolderFiles: { 'refs/heads/feat/x': `${LANDED}\n` },
					commonFiles: { 'refs/heads/feat/x': `${NEWER}\n` },
				}),
			head: LANDED,
		},
		{
			name: 'a branch whose ref is only packed → the sha of its packed-refs line, the comments and peeled lines skipped',
			worktree: () =>
				linkedWorktreeWith({
					head: 'ref: refs/heads/feat/x',
					commonFiles: {
						'packed-refs': [
							'# pack-refs with: peeled fully-peeled sorted',
							`${OTHER} refs/heads/feat/other`,
							`${NEWER} refs/tags/v1`,
							`^${LANDED}`,
							`${LANDED} refs/heads/feat/x`,
							'',
						].join('\n'),
					},
				}),
			head: LANDED,
		},
		{
			name: 'a ref that no file holds → undefined',
			worktree: () =>
				linkedWorktreeWith({
					head: 'ref: refs/heads/feat/x',
					commonFiles: { 'packed-refs': `${OTHER} refs/heads/feat/other\n` },
				}),
			head: undefined,
		},
		{
			name: 'a folder with no .git → undefined',
			worktree: () => temporaryFolder('dialecte-worktree-head-'),
			head: undefined,
		},
		{
			name: 'a .git file naming a git folder that is gone → undefined',
			worktree: () => {
				const root = temporaryFolder('dialecte-worktree-head-')
				writeFiles({ root, files: { '.git': `gitdir: ${join(root, 'gone')}\n` } })
				return root
			},
			head: undefined,
		},
	])('$name', ({ worktree, head }) => {
		expect(worktreeHeadFromFiles({ worktree: worktree() })).toBe(head)
	})

	it.each<{ name: string; prepare: (root: string) => void }>([
		{ name: 'a real worktree on a branch, its ref loose', prepare: () => undefined },
		{
			name: 'the same worktree once git packed its refs',
			prepare: (root) => git({ root, args: ['pack-refs', '--all'] }),
		},
	])('$name → the commit git reports', ({ prepare }) => {
		const lot = landingRepository()
		prepare(lot.root)

		expect(worktreeHeadFromFiles({ worktree: lot.worktree })).toBe(headOfWorktree(lot.worktree))
	})

	it('a main checkout, its .git a folder → its HEAD', () => {
		const lot = landingRepository()
		const expected = git({ root: lot.root, args: ['rev-parse', 'HEAD'] }).trim()

		expect(worktreeHeadFromFiles({ worktree: lot.root })).toBe(expected)
	})
})
