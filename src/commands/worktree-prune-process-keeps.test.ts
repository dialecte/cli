/**
 * `worktree prune` (the plan, no `--reclaim`): a gone worktree whose prune is held is kept, its item read whole.
 */
import { rmSync } from 'node:fs'
import { join } from 'node:path'

import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { runWorktreeAdd, runWorktreePrune } from './worktree.ts'

import { describe, expect, it } from 'vitest'

import type { ProcessFolder } from '../lib/worktree/worktree.types.ts'

/** Scratch repositories and worktrees: seconds on a loaded machine, never a measure of speed. */
const SCRATCH_WORKSPACE_TIMEOUT = 60_000

/** A workspace holding the repository `core` on `main` with one commit, and a merged clean worktree of it. */
function createMergedWorktree(): { workspace: string; core: string; worktree: string } {
	const workspace = temporaryFolder('dialecte-prune-process-')
	const core = initializeRepository({
		root: join(workspace, 'core'),
		files: { '.gitignore': 'node_modules\n', 'src/index.ts': 'export {}\n' },
	})
	const added = runWorktreeAdd({
		argv: [core, 'feat/agent', '--json'],
		cwd: workspace,
		now: new Date(),
		colour: false,
	})
	expect(added.exitCode).toBe(0)
	const { worktree } = JSON.parse(added.output) as { worktree: string }
	writeFiles({ root: worktree, files: { 'src/agent.ts': 'export {}\n' } })
	git({ root: worktree, args: ['add', 'src/agent.ts'] })
	git({ root: worktree, args: ['commit', '-q', '-m', 'feat: agent'] })
	git({ root: core, args: ['merge', '-q', '--ff-only', 'feat/agent'] })
	return { workspace, core, worktree }
}

/** A merged clean worktree of `repository` on `branch`, added after every earlier one landed: its path. */
function addMergedWorktree(params: {
	workspace: string
	repository: string
	branch: string
}): string {
	const added = runWorktreeAdd({
		argv: [params.repository, params.branch, '--json'],
		cwd: params.workspace,
		now: new Date(),
		colour: false,
	})
	expect(added.exitCode).toBe(0)
	const { worktree } = JSON.parse(added.output) as { worktree: string }
	const file = `src/${params.branch.replace('/', '-')}.ts`
	writeFiles({ root: worktree, files: { [file]: 'export {}\n' } })
	git({ root: worktree, args: ['add', file] })
	git({ root: worktree, args: ['commit', '-q', '-m', `feat: ${params.branch}`] })
	git({ root: params.repository, args: ['merge', '-q', '--ff-only', params.branch] })
	return worktree
}

/** No process anywhere. */
function noProcess(): ProcessFolder[] {
	return []
}

describe(
	'worktree prune --yes: a worktree and its branch decided again at the move',
	{ timeout: SCRATCH_WORKSPACE_TIMEOUT },
	() => {
		it('--json, a gone worktree whose prune is held by a gone detached worktree kept → the held item carries its branch', async () => {
			const { workspace, core, worktree } = createMergedWorktree()
			const detached = addMergedWorktree({ workspace, repository: core, branch: 'feat/detached' })
			git({ root: detached, args: ['checkout', '-q', '--detach'] })
			rmSync(detached, { recursive: true })
			rmSync(worktree, { recursive: true })

			const result = await runWorktreePrune({
				argv: ['--root', workspace, '--json'],
				cwd: workspace,
				scratchRoot: temporaryFolder('dialecte-scratch-root-'),
				isTerminal: false,
				confirm: async () => false,
				listProcesses: noProcess,
			})
			const plan = JSON.parse(result.output) as {
				repositories: { items: { kind: string; name: string; branch?: string; kept?: string }[] }[]
			}
			const held = plan.repositories
				.flatMap((repository) => repository.items)
				.find((item) => item.kind === 'worktree' && item.name === worktree)

			expect(held).toEqual({
				kind: 'worktree',
				name: worktree,
				branch: 'feat/agent',
				kept: expect.stringContaining(detached),
				keepKind: 'lostWork',
			})
		})
	},
)
