/**
 * A lot never judges itself: a cli started from a linked worktree of the cli repository refuses to act in any work tree
 * of that same repository (the worktree itself, another worktree, the main checkout, a sub-folder), and allows main's
 * build, main's sources, an installed cli, another repository and a folder outside any repository.
 */
import { join } from 'node:path'

import { OWN_VERSION } from '../../../test/cli-floor-workspace.constants.ts'
import { createSelfJudgeWorkspace } from '../../../test/self-judge-workspace.ts'
import { selfJudgeRefusalOf } from './self-judge.ts'

import { describe, expect, it } from 'vitest'

import type { RunningCli } from './cli-floor.types.ts'

type SelfJudgeWorkspace = ReturnType<typeof createSelfJudgeWorkspace>

/** The guard's answer for `tdd` over the folders, or the message it threw. */
function judgedOf(params: {
	folders: string[]
	running: RunningCli
}): string[] | undefined | { thrown: string } {
	try {
		return selfJudgeRefusalOf({ folders: params.folders, command: 'tdd', running: params.running })
	} catch (error) {
		return { thrown: error instanceof Error ? error.message : String(error) }
	}
}

/** The running cli started by `path` (its real path), at the sources' own version. */
function runningFrom(path: string): RunningCli {
	return { version: OWN_VERSION, invokedPath: path, realPath: path }
}

/** The paths a case's cli is started by. */
function startPathsOf(workspace: SelfJudgeWorkspace): Record<StartPoint, string> {
	return {
		mainBuild: join(workspace.main, 'dist', 'cli.js'),
		mainSources: join(workspace.main, 'src', 'cli.ts'),
		sourcesA: join(workspace.worktreeA, 'src', 'cli.ts'),
		installed: workspace.installedEntry,
	}
}

/** The refusal of `tdd` started from worktree A's sources: the worktree, how it was started, main's build. */
function refusedFromWorktreeA(workspace: SelfJudgeWorkspace): string[] {
	const started = join(workspace.worktreeA, 'src', 'cli.ts')
	return [
		`tdd: this cli runs from the linked worktree ${workspace.worktreeA} (started as ${started}), and a worktree never judges its own repository: run the main checkout’s build, node ${workspace.main}/dist/cli.js tdd … (npm run build in ${workspace.main} first); nothing done`,
	]
}

/** No refusal: the guard allows. */
function allowed(): undefined {
	return undefined
}

type StartPoint = 'mainBuild' | 'mainSources' | 'sourcesA' | 'installed'
type FolderPoint = 'main' | 'worktreeA' | 'worktreeB' | 'subFolderA' | 'unrelated' | 'outside'

describe('selfJudgeRefusalOf', () => {
	const ROWS: Array<{
		name: string
		started: StartPoint
		folder: FolderPoint
		expected: (workspace: SelfJudgeWorkspace) => string[] | undefined
	}> = [
		{
			name: "S1 main's dist/cli.js acting in worktree A -> allowed",
			started: 'mainBuild',
			folder: 'worktreeA',
			expected: allowed,
		},
		{
			name: "S2 worktree A's src/cli.ts acting in worktree A -> refused, naming main's build",
			started: 'sourcesA',
			folder: 'worktreeA',
			expected: refusedFromWorktreeA,
		},
		{
			name: "S3 worktree A's src/cli.ts acting in worktree B -> refused",
			started: 'sourcesA',
			folder: 'worktreeB',
			expected: refusedFromWorktreeA,
		},
		{
			name: "S4 worktree A's src/cli.ts acting in the main checkout -> refused",
			started: 'sourcesA',
			folder: 'main',
			expected: refusedFromWorktreeA,
		},
		{
			name: "S5 worktree A's src/cli.ts acting in another repository -> allowed",
			started: 'sourcesA',
			folder: 'unrelated',
			expected: allowed,
		},
		{
			name: 'S6 the cli installed in worktree A acting in worktree A -> allowed',
			started: 'installed',
			folder: 'worktreeA',
			expected: allowed,
		},
		{
			name: "S7 the main checkout's src/cli.ts acting in worktree A -> allowed",
			started: 'mainSources',
			folder: 'worktreeA',
			expected: allowed,
		},
		{
			name: "S12 worktree A's src/cli.ts acting in a sub-folder of worktree A -> refused",
			started: 'sourcesA',
			folder: 'subFolderA',
			expected: refusedFromWorktreeA,
		},
		{
			name: "S13 worktree A's src/cli.ts acting in a folder outside any repository -> allowed, nothing thrown",
			started: 'sourcesA',
			folder: 'outside',
			expected: allowed,
		},
	]

	it.each(ROWS)('$name', ({ started, folder, expected }) => {
		const workspace = createSelfJudgeWorkspace()

		const judged = judgedOf({
			folders: [workspace[folder]],
			running: runningFrom(startPathsOf(workspace)[started]),
		})

		expect(judged).toEqual(expected(workspace))
	})
})
