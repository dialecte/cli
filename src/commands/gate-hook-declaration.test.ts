/**
 * `gate --hook` and the declaration: a commit whose lot base cannot be resolved is refused with the text, and one that
 * repaired a `package.json` the base holds unreadable goes through, saying whose declaration counts. A merge commit,
 * whose files no step judges, goes through whatever the base reads.
 */
import { FILE } from '../../test/commit-set-lot.constants.ts'
import { commitSetLineOf, commitSetLotOf } from '../../test/commit-set-lot.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import {
	commitAll,
	declarationNoteOf,
	repairedVitestLot,
	unreadTextOf,
	unresolveBase,
} from '../../test/package-declaration-lot.ts'
import { stageIn } from '../../test/scope-guard-lot.ts'
import { countingStep, createCounter } from '../../test/scratch-checks.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A full gate and a hook that run one passing step. */
function hookedDialecte(): Record<string, unknown> {
	const check = countingStep({ counter: createCounter(), name: 'check' })
	return { gate: { full: [check], hook: [check] } }
}

/** Merges `branch` into the branch of `root`, `MERGE_HEAD` set. */
function startMerge(params: { root: string; branch: string }): void {
	const { root, branch } = params
	git({ root, args: ['merge', '-q', '--no-ff', '--no-commit', branch] })
}

/** A package with a hook list, merging a side branch, its worktree naming a base branch that does not exist. */
function mergingPackage(): string {
	const root = createVitestPackage({ dialecte: hookedDialecte() })
	unresolveBase(root)
	commitAll(root)
	git({ root, args: ['checkout', '-q', '-b', 'side'] })
	writeFiles({ root, files: { 'NOTES.md': 'A side note.\n' } })
	commitAll(root)
	git({ root, args: ['checkout', '-q', '-'] })
	startMerge({ root, branch: 'side' })
	return root
}

/** Stages a change of the lot that touches no test and no production. */
function stageNote(root: string): void {
	writeFiles({ root, files: { 'README.md': 'A note.\n' } })
	git({ root, args: ['add', '-A'] })
}

describe('gate --hook and the declaration', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('the lot base not resolvable → the commit is refused with the text', async () => {
		const root = createVitestPackage({ dialecte: hookedDialecte() })
		git({ root, args: ['checkout', '-q', '-b', 'lot'] })
		unresolveBase(root)
		commitAll(root)
		stageNote(root)

		const result = await runHookIn({ cwd: root })

		expect(result.exitCode).toBe(1)
		expect(result.output).toContain(unreadTextOf(root))
	})

	it('a base package.json that does not parse, repaired in the work tree → commits, saying so', async () => {
		const root = repairedVitestLot({ dialecte: hookedDialecte() })
		git({ root, args: ['add', '-A'] })

		const result = await runHookIn({ cwd: root })

		expect(result.exitCode).toBe(0)
		expect(result.output).toContain(declarationNoteOf(root))
	})

	it('a merge commit, a hook list, the lot base not resolvable → commits, the tdd step skipped as a merge', async () => {
		const root = mergingPackage()

		const result = await runHookIn({ cwd: root })

		expect({
			exitCode: result.exitCode,
			tdd: result.output.split('\n').filter((line) => /^(ok|skip|FAIL) +tdd /.test(line)),
		}).toEqual({
			exitCode: 0,
			tdd: [
				'skip  tdd  a merge commit: its cases were proven on their branches, CI runs the merged suite',
			],
		})
	})

	it('a merge commit on a lot branch, no hook list, the lot base not resolvable → commits', async () => {
		const lot = commitSetLotOf({ dialecte: { baseBranch: 'nowhere' } })
		startMerge({ root: lot.worktree, branch: 'main' })

		const result = await runHookIn({ cwd: lot.worktree })

		expect({ exitCode: result.exitCode, output: result.output }).toEqual({
			exitCode: 0,
			output: expect.not.stringContaining('dialecte.baseBranch names nowhere'),
		})
	})

	it('a commit on a review throwaway, no hook list, the lot base not resolvable → commits', async () => {
		const lot = commitSetLotOf({ dialecte: { baseBranch: 'nowhere' } })
		git({ root: lot.worktree, args: ['checkout', '-q', '-b', `${lot.branch}-round-1`] })
		stageNote(lot.worktree)

		const result = await runHookIn({ cwd: lot.worktree })

		expect({ exitCode: result.exitCode, output: result.output }).toEqual({
			exitCode: 0,
			output: expect.not.stringContaining('dialecte.baseBranch names nowhere'),
		})
	})

	it('a declared partial commit, a worktree tsconfig.build.json that does not parse → commits its entry', async () => {
		const lot = commitSetLotOf({ dialecte: hookedDialecte() })
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
		writeFiles({
			root: lot.worktree,
			files: {
				'src/b1.ts': FILE,
				'src/b2.ts': FILE,
				'src/c.ts': FILE,
				'tsconfig.build.json': '{ "include": [',
			},
		})

		const result = await runHookIn({ cwd: lot.worktree })

		expect({ exitCode: result.exitCode, line: commitSetLineOf(result) }).toEqual({
			exitCode: 0,
			line: 'ok: entry 1 of 3: feat: a',
		})
	})
})
