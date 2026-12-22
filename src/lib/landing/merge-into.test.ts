/**
 * The merge helper land uses on a lot that holds a merge: every merge that stops is undone, and the answer is read from
 * git's state, never from its text. Real git in a scratch repository per case; a `git` placed first on the PATH fails
 * only the commands a row names and runs the real one for the rest. The helper reads the unmerged files with
 * `git diff --name-only --diff-filter=U` (or `git ls-files -u`): row 3.5's git fails exactly those reads.
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { MERGE_MESSAGE, MERGE_ROLES } from './merge-into.constants.ts'
import { mergeInto } from './merge-into.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ABORT_ERROR = 'fatal: could not move back to the original head'
const READ_ERROR = 'fatal: could not read the index'
const HOOK_ERROR = 'merge refused by the hook'

/**
 * A repository whose `lot` branch, checked out, holds one commit of its own on the base commit, and whose `tip`
 * branch holds one commit on the same base: a change of `x.txt` (a conflict with the lot's) when `conflicting`, else
 * a change of its own file.
 */
function lotAndTip(params: { conflicting: boolean }): { worktree: string; before: string } {
	const worktree = initializeRepository({
		root: temporaryFolder('dialecte-merge-into-'),
		files: { 'x.txt': 'base\n' },
	})
	git({ root: worktree, args: ['switch', '-q', '-c', 'tip'] })
	writeFiles({
		root: worktree,
		files: params.conflicting ? { 'x.txt': 'tip\n' } : { 'tip.txt': 'tip\n' },
	})
	git({ root: worktree, args: ['add', '-A'] })
	git({ root: worktree, args: ['commit', '-q', '-m', 'feat(x): the tip'] })
	git({ root: worktree, args: ['switch', '-q', '-c', 'lot', 'main'] })
	writeFiles({ root: worktree, files: { 'x.txt': 'lot\n' } })
	git({ root: worktree, args: ['commit', '-qam', 'feat(x): the lot'] })
	return { worktree, before: readHead({ worktree }) }
}

/** The worktree's HEAD commit. */
function readHead(params: { worktree: string }): string {
	return git({ root: params.worktree, args: ['rev-parse', 'HEAD'] }).trim()
}

/** Whether the worktree is mid-merge: `MERGE_HEAD` resolves. */
function hasMergeHead(params: { worktree: string }): boolean {
	const result = spawnSync('git', ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], {
		cwd: params.worktree,
		encoding: 'utf8',
	})
	return result.status === 0
}

/**
 * Puts a `git` first on the PATH that fails (exit 128, `stderr` on its error stream) every command whose arguments,
 * options such as `-c core.quotePath=false` included, match one of the shell `case` patterns `failing`, and runs the
 * real git, found on the PATH now, for every other command. `vi.unstubAllEnvs` puts the PATH back.
 */
function failGit(params: { failing: string[]; stderr: string }): void {
	const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim()
	if (real === '') throw new Error('no git on the PATH to stand in front of')
	const folder = temporaryFolder('dialecte-fake-git-')
	const script = join(folder, 'git')
	writeFileSync(
		script,
		[
			'#!/bin/sh',
			'case " $* " in',
			`${params.failing.join('|')})`,
			`\tprintf '%s\\n' '${params.stderr}' >&2`,
			'\texit 128',
			'\t;;',
			'esac',
			`exec '${real}' "$@"`,
			'',
		].join('\n'),
	)
	chmodSync(script, 0o755)
	vi.stubEnv('PATH', `${folder}${delimiter}${process.env.PATH ?? ''}`)
}

/** A `pre-merge-commit` hook in the repository that refuses every merge commit. */
function refuseMergeCommits(params: { worktree: string }): void {
	const hook = join(params.worktree, '.git', 'hooks', 'pre-merge-commit')
	writeFileSync(hook, `#!/bin/sh\necho "${HOOK_ERROR}" >&2\nexit 1\n`)
	chmodSync(hook, 0o755)
}

describe('mergeInto', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('a tip that conflicts -> conflict naming the file, no MERGE_HEAD, HEAD as before', () => {
		const { worktree, before } = lotAndTip({ conflicting: true })

		expect({
			answer: mergeInto({ worktree, tip: 'tip', role: MERGE_ROLES.ontoOrigin }),
			mergeHead: hasMergeHead({ worktree }),
			head: readHead({ worktree }),
		}).toEqual({
			answer: { kind: 'conflict', files: ['x.txt'] },
			mergeHead: false,
			head: before,
		})
	})

	it("a conflicting tip whose git merge --abort fails -> notUndone with the file and git's reason", () => {
		const { worktree } = lotAndTip({ conflicting: true })
		failGit({ failing: ['*" merge --abort "*'], stderr: ABORT_ERROR })

		expect(mergeInto({ worktree, tip: 'tip', role: MERGE_ROLES.onParentTip })).toEqual({
			kind: 'notUndone',
			files: ['x.txt'],
			reason: expect.stringContaining(ABORT_ERROR),
		})
	})

	it("a clean tip and a pre-merge-commit hook that exits 1 -> failed with the hook's line, no MERGE_HEAD, HEAD as before", () => {
		const { worktree, before } = lotAndTip({ conflicting: false })
		refuseMergeCommits({ worktree })

		expect({
			answer: mergeInto({ worktree, tip: 'tip', role: MERGE_ROLES.followHost }),
			mergeHead: hasMergeHead({ worktree }),
			head: readHead({ worktree }),
		}).toEqual({
			answer: { kind: 'failed', reason: expect.stringContaining(HOOK_ERROR) },
			mergeHead: false,
			head: before,
		})
	})

	it.each(Object.entries(MERGE_ROLES).map(([move, role]) => ({ move, role })))(
		'a clean tip with merge.log=true and merge.ff=only, the $move role -> done, a two-parent commit whose message is the template with the role',
		({ role }) => {
			const { worktree, before } = lotAndTip({ conflicting: false })
			git({ root: worktree, args: ['config', 'merge.log', 'true'] })
			git({ root: worktree, args: ['config', 'merge.ff', 'only'] })
			const tip = git({ root: worktree, args: ['rev-parse', 'tip'] }).trim()

			// the actual side runs the merge first; the expected side, evaluated after it, reads the new HEAD
			expect({
				answer: mergeInto({ worktree, tip: 'tip', role }),
				parents: git({ root: worktree, args: ['rev-list', '--parents', '-n', '1', 'HEAD'] })
					.trim()
					.split(' ')
					.slice(1),
				message: git({ root: worktree, args: ['log', '-1', '--format=%B'] }).replace(/\n+$/, ''),
			}).toEqual({
				answer: { kind: 'done', head: readHead({ worktree }) },
				parents: [before, tip],
				message: MERGE_MESSAGE.replace('{role}', role),
			})
		},
	)

	it('a conflicting tip and a git that fails the unmerged-file read -> failed, no MERGE_HEAD', () => {
		const { worktree } = lotAndTip({ conflicting: true })
		// fails every form of the unmerged-file read: the diff of unmerged paths and the index's unmerged entries
		failGit({
			failing: [
				'*" diff "*"--diff-filter=U"*',
				'*" ls-files "*" -u "*',
				'*" ls-files "*" --unmerged "*',
			],
			stderr: READ_ERROR,
		})

		expect({
			answer: mergeInto({ worktree, tip: 'tip', role: MERGE_ROLES.ontoOrigin }),
			mergeHead: hasMergeHead({ worktree }),
		}).toEqual({
			answer: { kind: 'failed', reason: expect.stringContaining(READ_ERROR) },
			mergeHead: false,
		})
	})
})
