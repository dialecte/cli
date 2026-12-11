/**
 * `lot land` holds first that the lot worktree has no uncommitted change (staged, unstaged or untracked, git's own
 * reading): the refusal names the sorted paths and the route, and nothing is written or pushed.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { commitFirstLineFor, unreadableLineFor } from '../../../test/commit-first.ts'
import { landingRepository, recordingHost } from '../../../test/land-lot.ts'
import { writeOwnCommits } from '../../../test/landing-repository.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { LANDED_FILE } from '../landing/landed-record.constants.ts'
import { LOT_FOLDER_EXCLUDE } from '../worktree/worktree.constants.ts'
import { LANDING_FILE } from './land-lot.constants.ts'
import { landLot } from './land-lot.ts'

import { describe, expect, it } from 'vitest'

import type { LandingRepository } from '../../../test/land-lot.types.ts'

const LOT = '0001-repo-x'
const NOW = new Date('2026-11-16T03:00:00Z')

/** `landLot` of the landing repository's lot, on `branch` (the lot's own when left out). */
function land(params: { repository: LandingRepository; branch?: string }) {
	const { host, calls } = recordingHost()
	const result = landLot({
		...params.repository,
		lot: LOT,
		branch: params.branch ?? 'feat/x',
		base: 'main',
		host,
		now: NOW,
	})
	return { result, calls }
}

/** The line the refusal prints for `paths`, as the constant fills it. */
function refusalFor(paths: string[]): string {
	return commitFirstLineFor({ verb: 'land', lot: LOT, paths })
}

/** The repository's exclude file, shared by its worktrees. */
function excludeFileOf(repository: LandingRepository): string {
	return git({
		root: repository.worktree,
		args: ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude'],
	}).trim()
}

/** The commit origin holds for the lot's branch; empty when it has none. */
function originBranchOf(repository: LandingRepository): string {
	return git({ root: repository.root, args: ['ls-remote', repository.origin, 'refs/heads/feat/x'] })
		.split('\t')[0]
		.trim()
}

type Row = {
	label: string
	setup: (repository: LandingRepository) => void
	/** The branch landLot is asked to land (the lot's own when left out). */
	branch?: string
	paths: string[]
}

/** A file written in the worktree, untracked. */
function writeNew(params: { repository: LandingRepository; path: string }): void {
	writeFiles({ root: params.repository.worktree, files: { [params.path]: 'export {}\n' } })
}

/** The worktree's status, one path per line, as git reads it. */
function statusOf(repository: LandingRepository): string {
	return git({
		root: repository.worktree,
		args: ['status', '--porcelain=v1', '--untracked-files=all', '--no-renames'],
	})
}

const REFUSED: Row[] = [
	{
		label: 'an untracked new file',
		setup: function untrackedFile(repository) {
			writeNew({ repository, path: 'src/new.ts' })
		},
		paths: ['src/new.ts'],
	},
	{
		label: 'a staged-only new file',
		setup: function stagedFile(repository) {
			writeNew({ repository, path: 'src/new.ts' })
			git({ root: repository.worktree, args: ['add', 'src/new.ts'] })
		},
		paths: ['src/new.ts'],
	},
	{
		label: 'an unstaged edit of a tracked file',
		setup: function editedFile(repository) {
			writeFiles({ root: repository.worktree, files: { 'src/x.ts': 'export const x = 3\n' } })
		},
		paths: ['src/x.ts'],
	},
	{
		label: 'a staged rename names both paths',
		setup: function stagedRename(repository) {
			git({ root: repository.worktree, args: ['mv', 'src/x.ts', 'src/y.ts'] })
		},
		paths: ['src/x.ts', 'src/y.ts'],
	},
	{
		label: 'an untracked folder of two files, each on its own, whatever status.showUntrackedFiles',
		setup: function untrackedFolder(repository) {
			writeNew({ repository, path: 'src/new/a.ts' })
			writeNew({ repository, path: 'src/new/b.ts' })
			git({ root: repository.worktree, args: ['config', 'status.showUntrackedFiles', 'normal'] })
		},
		paths: ['src/new/a.ts', 'src/new/b.ts'],
	},
	{
		label: 'an uncommitted file outside the lot scope (the brief holds src/x.ts only)',
		setup: function outsideScope(repository) {
			writeNew({ repository, path: 'src/out.ts' })
		},
		paths: ['src/out.ts'],
	},
	{
		label: 'a lot already merged on origin, a file left uncommitted',
		setup: function mergedWithLeftover(repository) {
			const own = git({ root: repository.worktree, args: ['rev-parse', 'HEAD'] }).trim()
			const cut = git({ root: repository.root, args: ['rev-parse', 'main'] }).trim()
			writeFiles({
				root: repository.lotFolder,
				files: {
					'identity.json': JSON.stringify({
						name: LOT,
						branch: 'feat/x',
						repository: repository.root,
						worktree: repository.worktree,
						base: { ref: 'main', commit: cut },
					}),
				},
			})
			writeOwnCommits({ lotFolder: repository.lotFolder, commits: [own] })
			git({ root: repository.worktree, args: ['push', '-q', 'origin', 'feat/x:main'] })
			writeNew({ repository, path: 'src/left.ts' })
		},
		paths: ['src/left.ts'],
	},
	{
		label:
			'a worktree on another branch than the lot, a file left uncommitted: the first check wins',
		setup: function otherBranchWithLeftover(repository) {
			writeNew({ repository, path: 'src/new.ts' })
		},
		branch: 'feat/other',
		paths: ['src/new.ts'],
	},
]

describe(
	'lot land - an uncommitted worktree is refused first',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each(REFUSED)(
			'$label -> exit 1, the paths named, nothing written or pushed, the files left as they were',
			({ setup, paths, branch }) => {
				const repository = landingRepository()
				setup(repository)
				const tip = git({ root: repository.worktree, args: ['rev-parse', 'HEAD'] }).trim()
				const status = statusOf(repository)

				const { result, calls } = land({ repository, branch })

				expect(result.exitCode).toBe(1)
				expect(result.lines).toEqual([refusalFor(paths)])
				for (const path of paths) expect(result.lines[0]).toContain(path)
				expect(calls).toEqual([])
				expect(originBranchOf(repository)).toBe('')
				expect(existsSync(join(repository.lotFolder, LANDING_FILE))).toBe(false)
				expect(existsSync(join(repository.lotFolder, LANDED_FILE))).toBe(false)
				expect(git({ root: repository.worktree, args: ['rev-parse', 'HEAD'] }).trim()).toBe(tip)
				expect(statusOf(repository)).toBe(status)
			},
		)
	},
)

/** `land` with a throw kept as a value, so a row asserts on it. */
function attemptLand(repository: LandingRepository) {
	try {
		return { landed: land({ repository }), thrown: undefined }
	} catch (error) {
		return { landed: undefined, thrown: error }
	}
}

describe(
	'lot land - a worktree git cannot read is refused first',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('the worktree folder gone (no checkout left for git to read) -> no throw, exit 1, the unreadable line, nothing written or pushed', () => {
			const repository = landingRepository()
			rmSync(repository.worktree, { recursive: true, force: true })

			const { landed, thrown } = attemptLand(repository)

			expect(thrown).toBeUndefined()
			expect(landed?.result.exitCode).toBe(1)
			expect(landed?.result.lines).toEqual([unreadableLineFor({ verb: 'land', lot: LOT })])
			expect(landed?.calls).toEqual([])
			expect(originBranchOf(repository)).toBe('')
			expect(existsSync(join(repository.lotFolder, LANDING_FILE))).toBe(false)
			expect(existsSync(join(repository.lotFolder, LANDED_FILE))).toBe(false)
		})
	},
)

describe(
	'lot land - what the clean-tree hold does not count',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('an ignored file -> lands', () => {
			const repository = landingRepository()
			writeFileSync(excludeFileOf(repository), 'ignored.log\n', { flag: 'a' })
			writeFiles({ root: repository.worktree, files: { 'ignored.log': 'noise\n' } })

			const { result } = land({ repository })

			expect(result.exitCode).toBe(0)
			expect(originBranchOf(repository)).not.toBe('')
		})

		it("the lot declaration the engine writes, excluded as lot start's worktree excludes it -> lands", () => {
			const repository = landingRepository()
			writeFileSync(excludeFileOf(repository), `${LOT_FOLDER_EXCLUDE}\n`, { flag: 'a' })
			writeFiles({ root: repository.worktree, files: { '.dialecte/lot.json': '{}\n' } })

			const { result } = land({ repository })

			expect(result.exitCode).toBe(0)
			expect(readFileSync(join(repository.worktree, '.dialecte/lot.json'), 'utf8')).toBe('{}\n')
		})

		it('a clean worktree -> lands', () => {
			const repository = landingRepository()

			expect(land({ repository }).result.exitCode).toBe(0)
		})
	},
)
