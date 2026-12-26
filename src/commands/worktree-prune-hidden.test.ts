/**
 * `worktree prune` keeps a worktree holding an edit git status hides: a tracked file flagged skip-worktree or
 * assume-unchanged and edited reads clean, and its removal would delete the edit. Every worktree of a case is merged
 * and clean by git status, so the rule under test is the only one that may keep it.
 */
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { REFUSED_READ } from '../../test/failing-git.constants.ts'
import { failGitReadsOf } from '../../test/failing-git.ts'
import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { runWorktreeAdd, runWorktreePrune } from './worktree.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The tracked file a case hides from git status. */
const HELD_FILE = 'src/held.ts'

const EDIT = 'export const edited = 1\n'

/** Root reads a folder whatever its mode: the unreadable case cannot be made. */
const IS_ROOT = process.getuid?.() === 0

/** A workspace holding the repository `core` on `main` with one commit. */
function createWorkspace(): { workspace: string; core: string } {
	const workspace = temporaryFolder('dialecte-prune-hidden-')
	const core = initializeRepository({
		root: join(workspace, 'core'),
		files: { 'src/index.ts': 'export {}\n' },
	})
	return { workspace, core }
}

/** A worktree of `core` on `branch` with `file` committed in it, the branch merged into `main`: its path. */
function addMergedWorktree(params: {
	workspace: string
	core: string
	branch: string
	file: string
}): string {
	const { workspace, core, branch, file } = params
	const added = runWorktreeAdd({
		argv: [core, branch, '--json'],
		cwd: workspace,
		now: new Date(),
		colour: false,
	})
	expect(added.exitCode).toBe(0)
	const { worktree } = JSON.parse(added.output) as { worktree: string }
	writeFiles({ root: worktree, files: { [file]: 'export {}\n' } })
	git({ root: worktree, args: ['add', file] })
	git({ root: worktree, args: ['commit', '-q', '-m', `feat: ${branch}`] })
	git({ root: core, args: ['merge', '-q', '--no-edit', branch] })
	return worktree
}

/** Sets the index flag `flag` on `file` of `worktree`, then writes the edit the flag hides. */
function hideEdit(params: { worktree: string; file: string; flag: string }): void {
	const { worktree, file, flag } = params
	git({ root: worktree, args: ['update-index', flag, file] })
	writeFileSync(join(worktree, file), EDIT)
}

/** No process anywhere. */
function noProcess(): [] {
	return []
}

/** `worktree prune` over `workspace`: its exit code and lines; a throw read as a line no case expects. */
async function prune(params: {
	workspace: string
	argv: string[]
	atConfirm: () => void
}): Promise<{ exitCode: number; lines: string[] }> {
	try {
		const result = await runWorktreePrune({
			argv: ['--root', params.workspace, ...params.argv],
			cwd: params.workspace,
			scratchRoot: temporaryFolder('dialecte-scratch-root-'),
			isTerminal: true,
			confirm: async function confirmAfter() {
				params.atConfirm()
				return true
			},
			listProcesses: noProcess,
			spawner: createRecordingSpawner().spawner,
		})
		return { exitCode: result.exitCode, lines: result.output.split('\n') }
	} catch (error) {
		return { exitCode: -1, lines: [`thrown: ${(error as Error).message}`] }
	}
}

/** The plan alone: no `--yes`, nothing to confirm. */
function plan(workspace: string): Promise<{ exitCode: number; lines: string[] }> {
	return prune({ workspace, argv: [], atConfirm: function never() {} })
}

/** The plan line keeping the worktree `worktree` on `branch` for `reason`. */
function keptLine(params: { worktree: string; branch: string; reason: string }): string {
	return `  keep    worktree  ${params.worktree}  (${params.branch}: ${params.reason})`
}

/** Whether a line offers the command removing `worktree`. */
function offersRemoval(params: { lines: string[]; worktree: string }): boolean {
	return params.lines.some((line) => line.includes(`git worktree remove '${params.worktree}'`))
}

const HIDDEN_REASON = `1 path(s) hidden from git status, first: ${HELD_FILE}`

describe('worktree prune: an edit git status hides', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(['--skip-worktree', '--assume-unchanged'])(
		'a file flagged %s and edited -> the worktree kept naming the path, no remove command',
		async (flag) => {
			const { workspace, core } = createWorkspace()
			const branch = 'feat/agent'
			const worktree = addMergedWorktree({ workspace, core, branch, file: HELD_FILE })
			hideEdit({ worktree, file: HELD_FILE, flag })

			const { lines } = await plan(workspace)

			expect({
				kept: lines.includes(keptLine({ worktree, branch, reason: HIDDEN_REASON })),
				removed: offersRemoval({ lines, worktree }),
			}).toEqual({ kept: true, removed: false })
		},
	)

	it('a flagged path absent from disk -> the removal offered', async () => {
		const { workspace, core } = createWorkspace()
		const worktree = addMergedWorktree({ workspace, core, branch: 'feat/agent', file: HELD_FILE })
		git({ root: worktree, args: ['update-index', '--skip-worktree', HELD_FILE] })
		rmSync(join(worktree, HELD_FILE))

		const { lines } = await plan(workspace)

		expect(offersRemoval({ lines, worktree })).toBe(true)
	})

	it.skipIf(IS_ROOT)(
		'a flagged path whose lstat fails -> kept naming the error on one line, a sibling still offered',
		async () => {
			const { workspace, core } = createWorkspace()
			const branch = 'feat/agent'
			// a newline in the name: the error that quotes it spans two lines
			const file = 'src/locked/two\nlines.ts'
			const worktree = addMergedWorktree({ workspace, core, branch, file })
			const sibling = addMergedWorktree({
				workspace,
				core,
				branch: 'feat/sibling',
				file: 'src/sibling.ts',
			})
			git({ root: worktree, args: ['update-index', '--skip-worktree', file] })
			const locked = dirname(join(worktree, file))
			chmodSync(locked, 0o600)
			let lines: string[]
			try {
				;({ lines } = await plan(workspace))
			} finally {
				chmodSync(locked, 0o755)
			}

			const path = join(worktree, 'src/locked/two lines.ts')
			const reason = `hidden paths not read: EACCES: permission denied, lstat '${path}'`
			expect({
				kept: lines.includes(keptLine({ worktree, branch, reason })),
				removed: offersRemoval({ lines, worktree }),
				sibling: offersRemoval({ lines, worktree: sibling }),
			}).toEqual({ kept: true, removed: false, sibling: true })
		},
	)

	it('git ls-files -v failing -> the worktree kept naming the read, the prune goes on', async () => {
		const { workspace, core } = createWorkspace()
		const worktree = addMergedWorktree({ workspace, core, branch: 'feat/agent', file: HELD_FILE })
		const sibling = addMergedWorktree({
			workspace,
			core,
			branch: 'feat/sibling',
			file: 'src/sibling.ts',
		})
		failGitReadsOf({ pattern: 'ls-files -v -z' })

		const { exitCode, lines } = await plan(workspace)

		const reason = `hidden paths not read: git ls-files -v -z: ${REFUSED_READ}`
		expect({
			exitCode,
			kept: lines.includes(keptLine({ worktree, branch: 'feat/agent', reason })),
			sibling: lines.includes(keptLine({ worktree: sibling, branch: 'feat/sibling', reason })),
		}).toEqual({ exitCode: 0, kept: true, sibling: true })
	})

	it('--yes, a flag set and the file edited during the confirmation -> kept at the move, the edit stands', async () => {
		const { workspace, core } = createWorkspace()
		const branch = 'feat/agent'
		const worktree = addMergedWorktree({ workspace, core, branch, file: HELD_FILE })

		const { exitCode, lines } = await prune({
			workspace,
			argv: ['--yes'],
			atConfirm: function hideDuringTheQuestion() {
				hideEdit({ worktree, file: HELD_FILE, flag: '--skip-worktree' })
			},
		})

		const file = join(worktree, HELD_FILE)
		expect({
			exitCode,
			cross: lines.includes(`✗ ${worktree} kept: ${branch}: ${HIDDEN_REASON}`),
			edit: existsSync(file) ? readFileSync(file, 'utf8') : undefined,
		}).toEqual({ exitCode: 1, cross: true, edit: EDIT })
	})
})
