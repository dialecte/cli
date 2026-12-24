/**
 * The floor's seam guards `lot` and `handover` against a cli started from a linked worktree of the cli repository,
 * over the folders the words name (a lot's worktree, a lots file's repository), from an unrelated cwd too; the floor
 * refuses first, so a cli older than the floor gets the floor's lines only.
 */
import { join } from 'node:path'

import {
	ABOVE_VERSION,
	LOT_FULL_NAME,
	OWN_VERSION,
} from '../../../test/cli-floor-workspace.constants.ts'
import { addFloorLot, bareFolder, isolateState } from '../../../test/cli-floor-workspace.ts'
import { createStartWorkspace } from '../../../test/lot-start-workspace.ts'
import { writeFiles } from '../../../test/scratch-repository.ts'
import { createSelfJudgeWorkspace } from '../../../test/self-judge-workspace.ts'
import { lotRefusalExit } from '../store/lot-exits.ts'
import { floorRefusalOf, floorRefusalResultOf } from './cli-floor.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FloorCommand } from './cli-floor.types.ts'

type SelfJudgeWorkspace = ReturnType<typeof createSelfJudgeWorkspace>

/** What a case hands the floor beside the started path: where it runs and its words. */
type Invocation = { cwd: string; argv: string[]; command: FloorCommand }

/** The path worktree A's sources are started by. */
function sourcesOfWorktreeA(workspace: SelfJudgeWorkspace): string {
	return join(workspace.worktreeA, 'src', 'cli.ts')
}

/** The guard's line for `command` started from worktree A's sources: the worktree, how it was started, main's build. */
function guardLineOf(params: { command: FloorCommand; workspace: SelfJudgeWorkspace }): string {
	const { command, workspace } = params
	return `${command}: this cli runs from the linked worktree ${workspace.worktreeA} (started as ${sourcesOfWorktreeA(workspace)}), and a worktree never judges its own repository: run the main checkout’s build, node ${workspace.main}/dist/cli.js ${command} … (npm run build in ${workspace.main} first); nothing done`
}

/** A lot of another store whose identity names the repository and worktree A, its store listed in the state folder. */
function addLotOfWorktreeA(workspace: SelfJudgeWorkspace): void {
	isolateState()
	addFloorLot({
		start: createStartWorkspace(),
		repository: workspace.main,
		worktree: workspace.worktreeA,
	})
}

/** `lot status <lot>` from the unrelated repository, the lot naming worktree A. */
function lotStatusInvocation(workspace: SelfJudgeWorkspace): Invocation {
	addLotOfWorktreeA(workspace)
	return { cwd: workspace.unrelated, argv: ['status', LOT_FULL_NAME], command: 'lot' }
}

/** `lot status <lot> --json` from the unrelated repository, the lot naming worktree A. */
function lotStatusJsonInvocation(workspace: SelfJudgeWorkspace): Invocation {
	addLotOfWorktreeA(workspace)
	return { cwd: workspace.unrelated, argv: ['status', LOT_FULL_NAME, '--json'], command: 'lot' }
}

/** `handover <lots.json>` from the unrelated repository, the lots file naming the repository. */
function handoverLotsInvocation(workspace: SelfJudgeWorkspace): Invocation {
	isolateState()
	const folder = bareFolder()
	const lots = {
		repository: workspace.main,
		branch: 'main',
		head: '0000000',
		lots: [{ paths: ['src/'], message: 'feat: x' }],
	}
	writeFiles({ root: folder, files: { 'lots.json': `${JSON.stringify(lots, null, 2)}\n` } })
	return { cwd: workspace.unrelated, argv: [join(folder, 'lots.json')], command: 'handover' }
}

/** The refusal of `lot`, as text: exit 2, the guard's line. */
function refusedLot(workspace: SelfJudgeWorkspace): { exitCode: number; output: string } {
	return { exitCode: 2, output: guardLineOf({ command: 'lot', workspace }) }
}

/** The refusal of `lot` under `--json`: exit 2, `{ schema: 1, error: <the guard's line>, next: null }`. */
function refusedLotJson(workspace: SelfJudgeWorkspace): { exitCode: number; output: string } {
	const document = { schema: 1, error: guardLineOf({ command: 'lot', workspace }), next: null }
	return { exitCode: 2, output: JSON.stringify(document, null, 2) }
}

/** The refusal of `handover`, as text: exit 2, the guard's line. */
function refusedHandover(workspace: SelfJudgeWorkspace): { exitCode: number; output: string } {
	return { exitCode: 2, output: guardLineOf({ command: 'handover', workspace }) }
}

describe('floorRefusalResultOf: a cli started from a linked worktree', () => {
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	const ROWS: Array<{
		name: string
		invocationOf: (workspace: SelfJudgeWorkspace) => Invocation
		expected: (workspace: SelfJudgeWorkspace) => { exitCode: number; output: string }
	}> = [
		{
			name: 'S8 lot status of a lot naming worktree A, from an unrelated cwd -> exit 2, the guard’s line',
			invocationOf: lotStatusInvocation,
			expected: refusedLot,
		},
		{
			name: 'S11 handover <lots.json> naming the repository, from an unrelated cwd -> exit 2, the guard’s line',
			invocationOf: handoverLotsInvocation,
			expected: refusedHandover,
		},
		{
			name: 'C3 lot status of a lot naming worktree A, --json -> exit 2, { schema: 1, error: <line>, next: null }',
			invocationOf: lotStatusJsonInvocation,
			expected: refusedLotJson,
		},
	]

	it.each(ROWS)('$name', ({ invocationOf, expected }) => {
		const workspace = createSelfJudgeWorkspace()
		const invocation = invocationOf(workspace)

		const result = floorRefusalResultOf({
			...invocation,
			invokedPath: sourcesOfWorktreeA(workspace),
		})

		expect(result).toEqual(expected(workspace))
	})

	it('S10 a cli older than the floor, started from worktree A in worktree A -> the floor’s lines only, not the guard’s', () => {
		const workspace = createSelfJudgeWorkspace({ version: ABOVE_VERSION })
		const invokedPath = sourcesOfWorktreeA(workspace)
		const floorLines =
			floorRefusalOf({
				cwd: workspace.worktreeA,
				argv: ['red'],
				command: 'tdd',
				running: { version: OWN_VERSION, invokedPath, realPath: invokedPath },
			}) ?? []

		const result = floorRefusalResultOf({
			cwd: workspace.worktreeA,
			argv: ['red'],
			command: 'tdd',
			invokedPath,
		})

		expect({ result, floorFirstLine: floorLines[0] }).toEqual({
			result: lotRefusalExit({ lines: floorLines, json: false }),
			floorFirstLine: `tdd: this cli is @dialecte/cli ${OWN_VERSION}, started as ${invokedPath}, older than ${ABOVE_VERSION} that ${workspace.worktreeA} asks for (its package.json version at main); nothing done`,
		})
	})
})
