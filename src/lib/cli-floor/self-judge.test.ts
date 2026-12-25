/**
 * A lot never judges itself: a cli started from a linked worktree of the cli repository refuses to act in any work tree
 * of that same repository (the worktree itself, another worktree, the main checkout, a sub-folder), and allows main's
 * build, main's sources, an installed cli, another repository and a folder outside any repository. The main checkout is
 * told from its `.git` folder with no git process; a linked worktree whose main checkout git cannot read is refused
 * whatever it acts on: fail closed.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { OWN_VERSION } from '../../../test/cli-floor-workspace.constants.ts'
import { createSelfJudgeWorkspace } from '../../../test/self-judge-workspace.ts'
import { selfJudgeRefusalOf } from './self-judge.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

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

/** A `git` first on the PATH that leaves a mark when run and fails; the mark's path. */
function gitFirstOnPathMarking(params: { folder: string }): string {
	const bin = join(params.folder, 'bin')
	const marker = join(params.folder, 'git-ran')
	mkdirSync(bin)
	writeFileSync(join(bin, 'git'), `#!/bin/sh\ntouch '${marker}'\nexit 1\n`, { mode: 0o755 })
	vi.stubEnv('PATH', `${bin}${delimiter}${process.env.PATH ?? ''}`)
	return marker
}

describe('selfJudgeRefusalOf: git', () => {
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	it("S15 the main checkout's src/cli.ts acting in worktree A -> allowed, no git process run", () => {
		const workspace = createSelfJudgeWorkspace()
		const marker = gitFirstOnPathMarking({ folder: workspace.outside })

		const refusal = selfJudgeRefusalOf({
			folders: [workspace.worktreeA],
			command: 'tdd',
			running: runningFrom(join(workspace.main, 'src', 'cli.ts')),
		})

		expect({ refusal, gitRun: existsSync(marker) }).toEqual({ refusal: undefined, gitRun: false })
	})

	it("S14 worktree A's src/cli.ts, its .git naming a folder git cannot read, acting in another repository -> refused", () => {
		const workspace = createSelfJudgeWorkspace()
		writeFileSync(join(workspace.worktreeA, '.git'), `gitdir: ${join(workspace.outside, 'gone')}\n`)
		const started = join(workspace.worktreeA, 'src', 'cli.ts')

		const refusal = selfJudgeRefusalOf({
			folders: [workspace.unrelated],
			command: 'tdd',
			running: runningFrom(started),
		})

		expect(refusal).toEqual([
			`tdd: this cli runs from the linked worktree ${workspace.worktreeA} (started as ${started}), whose main checkout git cannot read, and a worktree never judges its own repository: run the main checkout’s build; nothing done`,
		])
	})
})
