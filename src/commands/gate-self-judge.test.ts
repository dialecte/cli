/**
 * `gate` refuses a cli started from a linked worktree of the cli repository before any mode, `--hook` too, and runs no
 * step; main's build runs the gate; `gate --help` is answered wherever the cli starts.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { CLI_SOURCE } from '../../test/cli-floor-workspace.constants.ts'
import { isolateState } from '../../test/cli-floor-workspace.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { createSelfJudgeWorkspace } from '../../test/self-judge-workspace.ts'
import { GATE_DEFINITION } from '../lib/command-map/definitions/gate.constants.ts'
import { renderCommandSection } from '../lib/command-map/render-help.ts'
import { gateRecordPathsOf } from '../lib/gate-records/gate-records.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

type SelfJudgeWorkspace = ReturnType<typeof createSelfJudgeWorkspace>

/** What a run left: its exit code, its output, and whether worktree A holds a `--fast` record (a step ran). */
type GateOutcome = { exitCode: number; output: string; fastRecorded: boolean }

/** The path worktree A's sources are started by. */
function sourcesOfWorktreeA(workspace: SelfJudgeWorkspace): string {
	return join(workspace.worktreeA, 'src', 'cli.ts')
}

/** The path main's build is started by. */
function buildOfMain(workspace: SelfJudgeWorkspace): string {
	return join(workspace.main, 'dist', 'cli.js')
}

/** The guard's line for `gate` started from worktree A's sources: the worktree, how it was started, main's build. */
function gateGuardLineOf(workspace: SelfJudgeWorkspace): string {
	return `gate: this cli runs from the linked worktree ${workspace.worktreeA} (started as ${sourcesOfWorktreeA(workspace)}), and a worktree never judges its own repository: run the main checkout’s build, node ${workspace.main}/dist/cli.js gate … (npm run build in ${workspace.main} first); nothing done`
}

/** The refusal: exit 2, the guard's line alone, no step run (no `--fast` record). */
function refusedGate(workspace: SelfJudgeWorkspace): GateOutcome {
	return { exitCode: 2, output: gateGuardLineOf(workspace), fastRecorded: false }
}

/** The refusal under `--json`: exit 2, the shared refusal document `{ schema, error, next: null }`, no step run. */
function refusedGateJson(workspace: SelfJudgeWorkspace): GateOutcome {
	const output = JSON.stringify(
		{ schema: 1, error: gateGuardLineOf(workspace), next: null },
		null,
		2,
	)
	return { exitCode: 2, output, fastRecorded: false }
}

/**
 * A `--fast` run of the fixture's one `true` step: exit 0, the hygiene (the installed copy undeclared), no tdd step,
 * the step's line, green; recorded.
 */
function ranGate(): GateOutcome {
	const output = [
		'ok    hygiene  no hygiene baseline (worktree not made by `dialecte worktree add`): the stash is not compared; warning: 2 new file(s) the change did not declare (--declare <path>): node_modules/@dialecte/cli/dist/cli.js, node_modules/@dialecte/cli/package.json',
		'skip  tdd  the package does not test with vitest',
		'ok    check  exit 0',
		'gate --fast: green',
	].join('\n')
	return { exitCode: 0, output, fastRecorded: true }
}

describe('runGate: a cli started from a linked worktree never judges its repository', () => {
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	const ROWS: Array<{
		name: string
		invokedPathOf: (workspace: SelfJudgeWorkspace) => string
		argv: string[]
		expected: (workspace: SelfJudgeWorkspace) => GateOutcome
	}> = [
		{
			name: 'C1 gate --fast started from worktree A’s sources, in worktree A -> exit 2, the guard’s line, no step run',
			invokedPathOf: sourcesOfWorktreeA,
			argv: ['--fast'],
			expected: refusedGate,
		},
		{
			name: 'C2 gate --hook started from worktree A’s sources (as DIALECTE_JUDGE would), in worktree A -> exit 2, the guard’s line, no step run',
			invokedPathOf: sourcesOfWorktreeA,
			argv: ['--hook'],
			expected: refusedGate,
		},
		{
			name: 'C5 gate --fast --json started from worktree A’s sources, in worktree A -> exit 2, { schema: 1, error: <line>, next: null }, no step run',
			invokedPathOf: sourcesOfWorktreeA,
			argv: ['--fast', '--json'],
			expected: refusedGateJson,
		},
		{
			name: 'C4 gate --fast started from main’s build, in worktree A -> exit 0, the true step’s line',
			invokedPathOf: buildOfMain,
			argv: ['--fast'],
			expected: ranGate,
		},
	]

	it.each(ROWS)(
		'$name',
		{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
		async ({ invokedPathOf, argv, expected }) => {
			isolateState()
			const workspace = createSelfJudgeWorkspace()

			const result = await runGate({
				cwd: workspace.worktreeA,
				argv,
				invokedPath: invokedPathOf(workspace),
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				fastRecorded: existsSync(gateRecordPathsOf(workspace.worktreeA).fast),
			}).toEqual(expected(workspace))
		},
	)

	it('H gate --help, the real sources started in worktree A -> the gate help, exit 0', () => {
		const workspace = createSelfJudgeWorkspace()

		const run = spawnSync(process.execPath, [CLI_SOURCE, 'gate', '--help'], {
			encoding: 'utf8',
			cwd: workspace.worktreeA,
		})

		expect({ status: run.status, stdout: run.stdout }).toEqual({
			status: 0,
			stdout: `${renderCommandSection(GATE_DEFINITION)}\n`,
		})
	})
})
