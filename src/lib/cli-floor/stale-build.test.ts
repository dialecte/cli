/**
 * A stale build judges nothing: a built cli in a checkout of the cli whose stamped commit no longer holds the
 * checkout's sources refuses `lot`, `tdd` and `handover`, whatever repository they act on, naming the rebuild and
 * the sources route. An installed cli, the sources and a worktree's own refusal are left as they are.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { OWN_VERSION } from '../../../test/cli-floor-workspace.constants.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { createSelfJudgeWorkspace } from '../../../test/self-judge-workspace.ts'
import { runningJudge } from '../judge/running-judge.ts'
import { floorRefusalResultOf } from './cli-floor.ts'
import { staleBuildRefusalOf } from './stale-build.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CommandResult } from '../command-result.types.ts'
import type { Judge } from '../judge/judge.types.ts'
import type { FloorCommand, RunningCli } from './cli-floor.types.ts'

vi.mock('../judge/running-judge.ts', function mockedRunningJudge() {
	return { runningJudge: vi.fn() }
})

type SelfJudgeWorkspace = ReturnType<typeof createSelfJudgeWorkspace>

/** The commit the running cli was built from, and the HEAD its checkout moved to. */
type Moved = { built: string; head: string }

const UNKNOWN_COMMIT = '0'.repeat(40)
const SHORT_SHA = 7

function headOf(root: string): string {
	return git({ root, args: ['rev-parse', 'HEAD'] }).trim()
}

function commitFiles(params: { root: string; files: Record<string, string> }): void {
	writeFiles({ root: params.root, files: params.files })
	git({ root: params.root, args: ['add', '-A'] })
	git({ root: params.root, args: ['commit', '-q', '-m', 'chore: move'] })
}

/**
 * Commits a build config, then `files`, in the checkout: the build of the commit between the two is what runs.
 */
function moveHead(params: { root: string; files: Record<string, string> }): Moved {
	commitFiles({ root: params.root, files: { 'tsup.config.ts': 'export default {}\n' } })
	const built = headOf(params.root)
	commitFiles(params)
	return { built, head: headOf(params.root) }
}

const MOVED_SOURCES = { 'src/cli.ts': 'export const moved = 1\n' }
const MOVED_DOCUMENTS = { 'doc/guide.md': 'moved\n' }
const MOVED_BUILD_CONFIG = { 'tsup.config.ts': 'export default { watch: false }\n' }

function judgedBy(params: { commit: string; from: Judge['from'] }): void {
	vi.mocked(runningJudge).mockReturnValue({
		version: 1,
		commit: params.commit,
		dirty: false,
		from: params.from,
	})
}

function runningFrom(path: string): RunningCli {
	return { version: OWN_VERSION, invokedPath: path, realPath: path }
}

function buildOf(checkout: string): string {
	return join(checkout, 'dist', 'cli.js')
}

/** Whether a refusal names the built commit and the HEAD; undefined for no refusal. */
function namedCommitsOf(params: {
	text: string | undefined
	moved: Moved
}): { built: boolean; head: boolean } | undefined {
	const { text, moved } = params
	return text === undefined
		? undefined
		: {
				built: text.includes(moved.built.slice(0, SHORT_SHA)),
				head: text.includes(moved.head.slice(0, SHORT_SHA)),
			}
}

/** The fragments of `fragments` the text holds, each after the one before. */
function foundInOrder(params: { text: string; fragments: readonly string[] }): string[] {
	const found: string[] = []
	let from = 0
	for (const fragment of params.fragments) {
		const at = params.text.indexOf(fragment, from)
		if (at === -1) continue
		found.push(fragment)
		from = at + fragment.length
	}
	return found
}

function builtCommit(moved: Moved): Moved {
	return moved
}

function commitGitDoesNotHold(moved: Moved): Moved {
	return { built: UNKNOWN_COMMIT, head: moved.head }
}

function namingBoth(): { built: boolean; head: boolean } {
	return { built: true, head: true }
}

function noRefusal(): undefined {
	return undefined
}

describe('staleBuildRefusalOf', () => {
	const ROWS = [
		{
			name: 'T1 src/ differs since the build -> refused',
			files: MOVED_SOURCES,
			stampOf: builtCommit,
			expected: namingBoth,
		},
		{
			name: 'T1 only tsup.config.ts differs since the build -> refused',
			files: MOVED_BUILD_CONFIG,
			stampOf: builtCommit,
			expected: namingBoth,
		},
		{
			name: 'T1 only doc/ differs since the build -> allowed',
			files: MOVED_DOCUMENTS,
			stampOf: builtCommit,
			expected: noRefusal,
		},
		{
			name: 'T1 a built commit git does not hold -> refused',
			files: MOVED_DOCUMENTS,
			stampOf: commitGitDoesNotHold,
			expected: namingBoth,
		},
	]

	it.each(ROWS)('$name', ({ files, stampOf, expected }) => {
		const workspace = createSelfJudgeWorkspace()
		const moved = stampOf(moveHead({ root: workspace.main, files }))
		judgedBy({ commit: moved.built, from: 'build' })

		const running = runningFrom(buildOf(workspace.main))

		expect(
			namedCommitsOf({
				text: staleBuildRefusalOf({ command: 'tdd', running })?.join('\n'),
				moved,
			}),
		).toEqual(expected())
	})
})

/** The refusal of a text result. */
function textErrorOf(output: string): string {
	return output
}

/** The refusal of a `--json` result; empty unless it is the shared refusal document. */
function jsonErrorOf(output: string): string {
	const document = JSON.parse(output || '{}') as { schema?: number; error?: string; next?: null }
	return document.schema === 1 && document.next === null ? (document.error ?? '') : ''
}

describe('floorRefusalResultOf: a stale build', () => {
	const ROWS: Array<{
		name: string
		command: FloorCommand
		argv: string[]
		errorOf: (output: string) => string
	}> = [
		{ name: 'T2 lot -> refused', command: 'lot', argv: ['status'], errorOf: textErrorOf },
		{
			name: 'T2 lot --json -> refused',
			command: 'lot',
			argv: ['status', '--json'],
			errorOf: jsonErrorOf,
		},
		{ name: 'T2 tdd -> refused', command: 'tdd', argv: ['status'], errorOf: textErrorOf },
		{
			name: 'T2 tdd --json -> refused',
			command: 'tdd',
			argv: ['status', '--json'],
			errorOf: jsonErrorOf,
		},
		{ name: 'T2 handover -> refused', command: 'handover', argv: [], errorOf: textErrorOf },
		{
			name: 'T2 handover --json -> refused',
			command: 'handover',
			argv: ['--json'],
			errorOf: jsonErrorOf,
		},
	]

	it.each(ROWS)('$name', ({ command, argv, errorOf }) => {
		const workspace = createSelfJudgeWorkspace()
		const moved = moveHead({ root: workspace.main, files: MOVED_SOURCES })
		judgedBy({ commit: moved.built, from: 'build' })
		const fragments = [
			'rebuild',
			'merge',
			'again',
			'npm run build',
			`node ${workspace.main}/src/cli.ts ${command}`,
		]

		const result: CommandResult | undefined = floorRefusalResultOf({
			cwd: workspace.unrelated,
			argv,
			command,
			invokedPath: buildOf(workspace.main),
		})

		const error = errorOf(result?.output.toString() ?? '')
		expect({
			exitCode: result?.exitCode,
			names: namedCommitsOf({ text: error, moved }),
			said: foundInOrder({ text: error, fragments }),
			written: [workspace.main, workspace.unrelated].map((root) =>
				git({ root, args: ['status', '--porcelain'] }),
			),
		}).toEqual({ exitCode: 2, names: namingBoth(), said: fragments, written: ['', ''] })
	})
})

/** A `git` first on the PATH that leaves a mark when run and fails; the mark's path. */
function gitFirstOnPathMarking(folder: string): string {
	const bin = join(folder, 'bin')
	const marker = join(folder, 'git-ran')
	mkdirSync(bin)
	writeFileSync(join(bin, 'git'), `#!/bin/sh\ntouch '${marker}'\nexit 1\n`, { mode: 0o755 })
	vi.stubEnv('PATH', `${bin}${delimiter}${process.env.PATH ?? ''}`)
	return marker
}

/** A cli that runs, and where it acts. */
type Run = {
	cwd: string
	argv: string[]
	command: FloorCommand
	invokedPath: string
}

/** Worktree A's build, stale in worktree A, acting there. */
function staleWorktreeBuild(workspace: SelfJudgeWorkspace): Run {
	const moved = moveHead({ root: workspace.worktreeA, files: MOVED_SOURCES })
	judgedBy({ commit: moved.built, from: 'build' })
	return {
		cwd: workspace.worktreeA,
		argv: ['status'],
		command: 'tdd',
		invokedPath: buildOf(workspace.worktreeA),
	}
}

/** `lot status` from main's sources, its `dist/` left behind HEAD. */
function mainSourcesBesideStaleBuild(workspace: SelfJudgeWorkspace): Run {
	const moved = moveHead({ root: workspace.main, files: MOVED_SOURCES })
	judgedBy({ commit: moved.built, from: 'source' })
	return {
		cwd: workspace.main,
		argv: ['status'],
		command: 'lot',
		invokedPath: join(workspace.main, 'src', 'cli.ts'),
	}
}

function selfJudgeResult(workspace: SelfJudgeWorkspace): { exitCode: number; output: string } {
	const { main, worktreeA } = workspace
	return {
		exitCode: 2,
		output: `tdd: this cli runs from the linked worktree ${worktreeA} (started as ${buildOf(worktreeA)}), and a worktree never judges its own repository: run the main checkout’s build, node ${main}/dist/cli.js tdd … (npm run build in ${main} first); nothing done`,
	}
}

describe('floorRefusalResultOf: beside a stale build', () => {
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	const ROWS = [
		{
			name: "T5 a linked worktree's stale build in its own repository -> the self-judge refusal",
			runOf: staleWorktreeBuild,
			expected: selfJudgeResult,
		},
		{
			name: "T6 main's sources run lot status beside a stale dist/ -> allowed",
			runOf: mainSourcesBesideStaleBuild,
			expected: noRefusal,
		},
	]

	it.each(ROWS)('$name', ({ runOf, expected }) => {
		const workspace = createSelfJudgeWorkspace()
		const run = runOf(workspace)

		const result = floorRefusalResultOf(run)

		expect(result).toEqual(expected(workspace))
	})

	it('T4 an installed cli -> allowed, no git process run', () => {
		const workspace = createSelfJudgeWorkspace()
		judgedBy({ commit: UNKNOWN_COMMIT, from: 'build' })
		const marker = gitFirstOnPathMarking(workspace.outside)

		const result = floorRefusalResultOf({
			cwd: workspace.unrelated,
			argv: ['status'],
			command: 'tdd',
			invokedPath: workspace.installedEntry,
		})

		expect({ result, gitRun: existsSync(marker) }).toEqual({ result: undefined, gitRun: false })
	})
})
