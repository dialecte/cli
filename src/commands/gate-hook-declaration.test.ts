/**
 * `gate --hook` and the declaration: a commit whose lot base cannot be resolved is refused with the text, and one that
 * repaired a `package.json` the base holds unreadable goes through, saying whose declaration counts. A merge commit,
 * whose files no step judges, goes through whatever the base reads.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { FILE, WHOLE_FILES } from '../../test/commit-set-lot.constants.ts'
import { commitSetLotOf } from '../../test/commit-set-lot.ts'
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
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LiveOutput } from '../lib/progress/step-progress.types.ts'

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

const BROKEN_CONFIG = '{ "include": ['

/** Entry a of the commit list staged, the later entries written, the build config broken in the worktree. */
function partialCommitWithBrokenConfig(params: { dialecte: Record<string, unknown> }) {
	const lot = commitSetLotOf(params)
	stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
	writeFiles({
		root: lot.worktree,
		files: {
			'src/b1.ts': FILE,
			'src/b2.ts': FILE,
			'src/c.ts': FILE,
			'tsconfig.build.json': BROKEN_CONFIG,
		},
	})
	return lot
}

/** Adds, uncommitted, `dialecte.generatedDocs` naming `files` to the `package.json` of `root`. */
function declareGenerated(params: { root: string; files: string[] }): void {
	const { root, files } = params
	const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
	const dialecte = { ...manifest.dialecte, generatedDocs: files }
	const text = `${JSON.stringify({ ...manifest, dialecte }, null, '\t')}\n`
	writeFiles({ root, files: { 'package.json': text } })
}

type HookLines = { exitCode: number; lines: string[] }

/** The lines of a hook run's result. */
async function hookLines(cwd: string): Promise<HookLines> {
	const result = await runHookIn({ cwd })
	return { exitCode: result.exitCode, lines: result.output.split('\n') }
}

/** What a hook off a terminal printed: its live lines, then its result's. */
async function liveHookLines(cwd: string): Promise<HookLines> {
	const written: string[] = []
	const live: LiveOutput = {
		tty: false,
		writeLine: (line) => void written.push(line),
		rewriteLines: () => undefined,
	}
	const result = await runGate({ cwd, argv: ['--hook'], live })
	const lines = [...written, result.output].flatMap((text) => text.split('\n'))
	return { exitCode: result.exitCode, lines }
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

	it.each([
		{ label: 'a hook list', dialecte: hookedDialecte },
		{ label: 'no hook list', dialecte: () => ({}) },
	])(
		'a declared partial commit, $label, a worktree tsconfig.build.json that does not parse → refused with the text',
		async (row) => {
			const lot = partialCommitWithBrokenConfig({ dialecte: row.dialecte() })

			const result = await runHookIn({ cwd: lot.worktree })

			expect({ exitCode: result.exitCode, output: result.output }).toEqual({
				exitCode: 1,
				output: "gate: tsconfig.build.json does not read (']' expected.): repair it: nothing run",
			})
		},
	)

	it('the same partial commit, its high-risk file named generated in the worktree, no design → refused, design never passed', async () => {
		const dialecte = { ...hookedDialecte(), risk: { high: ['src/a1.ts'] } }
		const lot = partialCommitWithBrokenConfig({ dialecte })
		declareGenerated({ root: lot.worktree, files: ['src/a1.ts'] })

		const result = await runHookIn({ cwd: lot.worktree })

		expect({
			exitCode: result.exitCode,
			passedDesign: result.output.split('\n').filter((line) => /^ok +design /.test(line)),
		}).toEqual({ exitCode: 1, passedDesign: [] })
	})

	it.each([
		{ label: 'in the result', run: hookLines },
		{ label: 'with a live writer', run: liveHookLines },
	])(
		'a lot with no hook list, a base tsconfig.build.json that does not parse, repaired → commits, saying once whose counts, $label',
		async (row) => {
			const lot = commitSetLotOf({ baseFiles: { 'tsconfig.build.json': BROKEN_CONFIG } })
			stageIn({ root: lot.worktree, files: WHOLE_FILES })
			writeFiles({
				root: lot.worktree,
				files: { 'tsconfig.build.json': '{ "include": ["src"] }\n' },
			})
			const commit = git({
				root: lot.worktree,
				args: ['rev-parse', '--short', lot.repository.cut],
			}).trim()
			const note = `the declaration at the lot base ${commit} does not read (tsconfig.build.json: ']' expected.): this worktree's counts`

			const { exitCode, lines } = await row.run(lot.worktree)

			expect({ exitCode, said: lines.filter((line) => line.includes(note)).length }).toEqual({
				exitCode: 0,
				said: 1,
			})
		},
	)

	it('guard: a first commit, a worktree tsconfig.build.json that does not parse → commits, the tdd step skipped', async () => {
		const root = createVitestPackage({ dialecte: hookedDialecte() })
		git({ root, args: ['update-ref', '-d', 'HEAD'] })
		writeFiles({ root, files: { 'tsconfig.build.json': BROKEN_CONFIG } })
		git({ root, args: ['add', '-A'] })

		const result = await runHookIn({ cwd: root })

		expect({
			exitCode: result.exitCode,
			tdd: result.output.split('\n').filter((line) => /^(ok|skip|FAIL) +tdd /.test(line)),
		}).toEqual({
			exitCode: 0,
			tdd: ['skip  tdd  a first commit: no receipt can be taken before one, CI runs the suite'],
		})
	})
})
