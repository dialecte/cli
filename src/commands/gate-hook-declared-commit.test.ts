/**
 * `gate --hook`'s commit-set step (P-H): after the design step, on a commit of a lot's branch; it judges the commit
 * against the brief's commit list. A whole commit passes, a commit the list declares passes with its entry, any other
 * partial commit fails naming the paths left out; a throwaway, a terminal or simulated lot and a merge in progress skip
 * it; a worktree with no lot gives no line.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { writeStoreLot } from '../../test/brief-workspace.ts'
import { FILE, WHOLE_FILES } from '../../test/commit-set-lot.constants.ts'
import {
	commitSetLineOf,
	commitSetLotOf,
	lineViewOf,
	startHandoverRunIn,
} from '../../test/commit-set-lot.ts'
import { createHookPackage, runHookIn } from '../../test/gate-hook.ts'
import { addRoundOf, cancelLot } from '../../test/landing-lot.ts'
import { manifestOf, stageIn } from '../../test/scope-guard-lot.ts'
import { countingStep, createCounter } from '../../test/scratch-checks.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ScopeGuardLot } from '../../test/scope-guard-lot.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

/** The files of entries b and c of the commit list. */
const LATER_ENTRIES = { 'src/b1.ts': FILE, 'src/b2.ts': FILE, 'src/c.ts': FILE }

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A hook run read for its commit-set line, its exit and the line naming the step it failed at. */
function viewOf(result: CommandResult): {
	exitCode: number
	line: string | undefined
	failedAt: string[]
} {
	return {
		...lineViewOf(result),
		failedAt: result.output.split('\n').filter((line) => line.startsWith('gate --hook: failed at')),
	}
}

describe('gate --hook - the commit-set step on a lot branch', { timeout: 240_000 }, () => {
	type Row = {
		title: string
		change: (lot: ScopeGuardLot) => void
		line: string
		failedAt: string[]
		exitCode: number
	}

	const ROWS: Row[] = [
		{
			// the whole-commit pin: the three whole rows of the pure table were dropped, this row pins the whole verdict
			title: 'whole commit: every entry staged, nothing left out -> ok commit-set, whole commit',
			change: (lot) => stageIn({ root: lot.worktree, files: WHOLE_FILES }),
			line: 'ok: whole commit',
			failedAt: [],
			exitCode: 0,
		},
		{
			title:
				'whole commit holding a staged .dialecte/ record and leaving a stray untracked note -> whole',
			change: function stageWholeWithStrays(lot) {
				stageIn({ root: lot.worktree, files: WHOLE_FILES })
				writeFiles({ root: lot.worktree, files: { '.dialecte/mutation-records.json': '{}\n' } })
				git({ root: lot.worktree, args: ['add', '-f', '.dialecte/mutation-records.json'] })
				writeFiles({ root: lot.worktree, files: { 'notes.txt': 'a stray note\n' } })
			},
			line: 'ok: whole commit',
			failedAt: [],
			exitCode: 0,
		},
		{
			title: 'entry a staged, entries b and c left -> ok commit-set, entry 1 of 3 with its message',
			change: function leaveBAndC(lot) {
				stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
				writeFiles({ root: lot.worktree, files: LATER_ENTRIES })
			},
			line: 'ok: entry 1 of 3: feat: a',
			failedAt: [],
			exitCode: 0,
		},
		{
			title: 'entries a and b staged, entry c left -> ok commit-set, entry 2 of 3 with its message',
			change: function leaveC(lot) {
				stageIn({
					root: lot.worktree,
					files: { 'src/a1.ts': FILE, 'src/b1.ts': FILE, 'src/b2.ts': FILE },
				})
				writeFiles({ root: lot.worktree, files: { 'src/c.ts': FILE } })
			},
			line: 'ok: entry 2 of 3: feat: b',
			failedAt: [],
			exitCode: 0,
		},
		{
			title:
				"one of entry b's two files left out -> FAIL commit-set (split) naming the path, no later step run",
			change: function leaveOneOfB(lot) {
				stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE, 'src/b1.ts': FILE } })
				writeFiles({ root: lot.worktree, files: { 'src/b2.ts': FILE, 'src/c.ts': FILE } })
			},
			line: 'FAIL: entry 2 of the commit list is cut in two: src/b2.ts left out',
			failedAt: ['gate --hook: failed at commit-set'],
			exitCode: 1,
		},
		{
			title:
				'entry c staged while entry b is left out -> FAIL commit-set (order) naming the paths of b',
			change: function stageCNotB(lot) {
				stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE, 'src/c.ts': FILE } })
				writeFiles({ root: lot.worktree, files: { 'src/b1.ts': FILE, 'src/b2.ts': FILE } })
			},
			line: 'FAIL: entry 2 of the commit list is left out while a later entry is committed: src/b1.ts, src/b2.ts',
			failedAt: ['gate --hook: failed at commit-set'],
			exitCode: 1,
		},
	]

	for (const row of ROWS)
		it(row.title, async () => {
			const lot = commitSetLotOf()
			row.change(lot)

			await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
				exitCode: row.exitCode,
				line: row.line,
				failedAt: row.failedAt,
			})
		})

	it("a declared partial commit of a package declaring a hook list -> skip tdd, the receipts prove the lot's last commit", async () => {
		const check = countingStep({ counter: createCounter(), name: 'check' })
		const lot = commitSetLotOf({ dialecte: { gate: { full: [check], hook: [check] } } })
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
		writeFiles({ root: lot.worktree, files: LATER_ENTRIES })

		await expect(
			runHookIn({ cwd: lot.worktree }).then(function tddLine(result) {
				return {
					exitCode: result.exitCode,
					tdd: result.output.split('\n').filter((line) => /^(ok|skip|FAIL) +tdd /.test(line)),
				}
			}),
		).resolves.toEqual({
			exitCode: 0,
			tdd: [
				"skip  tdd  entry 1 of 3 of the brief's commit list: the receipts prove the lot's last commit",
			],
		})
	})

	it("a declared partial commit carrying none of a later entry's lock, node_modules installing the working lock -> ok commit-set, no install refusal", async () => {
		function lockOf(version: string): string {
			return `${JSON.stringify({ name: 'demo', lockfileVersion: 3, packages: { '': { name: 'demo' }, 'node_modules/a': { version } } })}\n`
		}
		const lot = commitSetLotOf({
			entries: [
				{ paths: ['src/in.ts', 'src/a1.ts'], message: 'feat: a' },
				{ paths: ['package-lock.json'], message: 'chore: lock' },
			],
			baseFiles: { '.gitignore': 'node_modules\n', 'package-lock.json': lockOf('1.0.0') },
		})
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
		writeFiles({
			root: lot.worktree,
			files: {
				'package-lock.json': lockOf('1.0.1'),
				'node_modules/a/package.json': '{"version":"1.0.1"}\n',
			},
		})

		await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
			exitCode: 0,
			line: 'ok: entry 1 of 2: feat: a',
			failedAt: [],
		})
	})

	it('a refusal names the way out under its line', async () => {
		const lot = commitSetLotOf()
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE, 'src/b1.ts': FILE } })
		writeFiles({ root: lot.worktree, files: { 'src/b2.ts': FILE } })

		await expect(runHookIn({ cwd: lot.worktree })).resolves.toMatchObject({
			output: expect.stringContaining(
				'stage the whole of each entry up to one and leave the rest, or commit everything',
			),
		})
	})
})

describe('gate --hook - the commit-set step skips', { timeout: 240_000 }, () => {
	const THROWAWAY_SKIP =
		"skip: a review throwaway: its round's fixes are held when they reach the lot's branch"
	it('a merge of the base while MERGE_HEAD is set -> skip commit-set', async () => {
		const lot = commitSetLotOf()
		git({ root: lot.worktree, args: ['merge', '-q', '--no-ff', '--no-commit', 'main'] })

		await expect(runHookIn({ cwd: lot.worktree }).then(commitSetLineOf)).resolves.toBe(
			"skip: a merge commit: the base's own paths are not the lot's; the next commit is judged",
		)
	})

	it('a review throwaway on <lot branch>-round-<n> -> skip commit-set', async () => {
		const lot = commitSetLotOf()
		const throwaway = addRoundOf({ lot, round: 1 })
		stageIn({ root: throwaway, files: { 'src/a1.ts': FILE } })

		await expect(runHookIn({ cwd: throwaway }).then(commitSetLineOf)).resolves.toBe(THROWAWAY_SKIP)
	})

	it('a review throwaway with an unconfirmed hand-over marker -> skip commit-set', async () => {
		const lot = commitSetLotOf()
		const throwaway = addRoundOf({ lot, round: 1 })
		stageIn({ root: throwaway, files: { 'src/a1.ts': FILE } })
		startHandoverRunIn({ ...lot, worktree: throwaway }, { pid: process.ppid })

		await expect(runHookIn({ cwd: throwaway }).then(commitSetLineOf)).resolves.toBe(THROWAWAY_SKIP)
	})

	it("a canceled lot's kept worktree -> skip commit-set, a terminal lot", async () => {
		const lot = commitSetLotOf()
		cancelLot(lot)
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })

		await expect(runHookIn({ cwd: lot.worktree }).then(commitSetLineOf)).resolves.toBe(
			'skip: a canceled lot: terminal, nothing lands from it',
		)
	})

	it("a simulated lot's branch -> skip commit-set", async () => {
		const lot = commitSetLotOf()
		writeStoreLot({
			workspace: lot.workspace,
			name: '0002-repo-simulated',
			scope: ['src/in.ts'],
			branch: 'feat/simulated',
			simulated: true,
		})
		const worktree = join(temporaryFolder('dialecte-simulated-branch-'), 'simulated')
		mkdirSync(join(worktree, '..'), { recursive: true })
		git({
			root: lot.root,
			args: ['worktree', 'add', '-q', '-b', 'feat/simulated', worktree, 'main'],
		})
		stageIn({ root: worktree, files: { 'src/a1.ts': FILE } })

		await expect(runHookIn({ cwd: worktree }).then(commitSetLineOf)).resolves.toBe(
			'skip: a simulated lot: a rehearsal, its commit list is not judged',
		)
	})
})

describe(
	'gate --hook - no commit-set line outside a lot (kept as today)',
	{ timeout: 240_000 },
	() => {
		it('a worktree with no lot, a partial commit -> no commit-set line', async () => {
			const { root } = createHookPackage()
			writeFiles({ root, files: { 'src/a.ts': 'export const a = 2\n', 'src/c.ts': FILE } })
			git({ root, args: ['add', '--', 'src/a.ts'] })

			await expect(runHookIn({ cwd: root }).then(commitSetLineOf)).resolves.toBeUndefined()
		})
	},
)

/** The package of a generator lot: `skills:generate` writes `generated` into `target`, `skills:check` wants it there. */
function generatorPackageOf(target: string): Record<string, string> {
	const check = {
		name: 'skills',
		run: 'npm run skills:check',
	}
	const packageJson = {
		name: 'demo',
		scripts: {
			'skills:generate': `node -e "require('fs').writeFileSync('${target}','generated'+String.fromCharCode(10))"`,
			'skills:check': `node -e "process.exit(require('fs').readFileSync('${target}','utf8')==='generated'+String.fromCharCode(10)?0:1)"`,
		},
		dialecte: { gate: { fast: [check], full: [check] } },
	}
	return { 'package.json': `${JSON.stringify(packageJson)}\n`, '.gitignore': 'node_modules\n' }
}

const CI_FIRST_WORKFLOW = [
	'name: ci',
	'on: [pull_request, merge_group]',
	'jobs:',
	'  ci-ok:',
	'    name: ci-ok',
	'',
].join('\n')

/** A two-entry lot (entry a: `src/in.ts`, `src/a1.ts`; entry b: `src/b1.ts`) whose package runs the generator. */
function generatorLotOf(params: { target: string; ciFirst: boolean }): ScopeGuardLot {
	return commitSetLotOf({
		entries: [
			{ paths: ['src/in.ts', 'src/a1.ts'], message: 'feat: a' },
			{ paths: ['src/b1.ts'], message: 'feat: b' },
		],
		baseFiles: {
			...generatorPackageOf(params.target),
			...(params.ciFirst && { '.github/workflows/ci.yml': CI_FIRST_WORKFLOW }),
		},
	})
}

describe(
	'gate --hook - the generator step on a declared partial commit',
	{ timeout: 240_000 },
	() => {
		it("a CI-first repository, entry a staged and entry b's file left unstaged -> the unstaged check passes", async () => {
			const lot = generatorLotOf({ target: 'src/a1.ts', ciFirst: true })
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': 'generated\n' } })
			writeFiles({ root: lot.worktree, files: { 'src/b1.ts': FILE } })

			await expect(runHookIn({ cwd: lot.worktree }).then(lineViewOf)).resolves.toEqual({
				exitCode: 0,
				line: 'ok: entry 1 of 2: feat: a',
			})
		})

		it('the same with a stray note outside the scope -> the unstaged check still fails, naming the note alone', async () => {
			const lot = generatorLotOf({ target: 'src/a1.ts', ciFirst: true })
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': 'generated\n' } })
			writeFiles({ root: lot.worktree, files: { 'src/b1.ts': FILE, 'notes.txt': 'a note\n' } })

			await expect(runHookIn({ cwd: lot.worktree })).resolves.toMatchObject({
				exitCode: 1,
				output: expect.stringMatching(
					/the commit must hold the working tree: stage notes\.txt\b(?!.*b1)/,
				),
			})
		})

		it("a hand-over repository, the generator rewriting a left entry's file -> passes", async () => {
			const lot = generatorLotOf({ target: 'src/b1.ts', ciFirst: false })
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
			writeFiles({ root: lot.worktree, files: { 'src/b1.ts': 'stale\n' } })

			await expect(runHookIn({ cwd: lot.worktree }).then(lineViewOf)).resolves.toEqual({
				exitCode: 0,
				line: 'ok: entry 1 of 2: feat: a',
			})
		})

		it("a hand-over repository, the generator rewriting a committed entry's file -> fails naming it", async () => {
			const lot = generatorLotOf({ target: 'src/a1.ts', ciFirst: false })
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': 'stale\n' } })
			writeFiles({ root: lot.worktree, files: { 'src/b1.ts': FILE } })

			await expect(runHookIn({ cwd: lot.worktree })).resolves.toMatchObject({
				exitCode: 1,
				output: expect.stringContaining('rewrote src/a1.ts'),
			})
		})
	},
)

describe('gate --hook - the commit-set step on edge commits', { timeout: 240_000 }, () => {
	it('entries a, b (b2 unwritten) and c: a and b1 committed then b2 committed with c left -> entry 2 of 3 both times', async () => {
		const lot = commitSetLotOf()
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE, 'src/b1.ts': FILE } })
		writeFiles({ root: lot.worktree, files: { 'src/c.ts': FILE } })
		const first = await runHookIn({ cwd: lot.worktree }).then(commitSetLineOf)
		git({ root: lot.worktree, args: ['commit', '-q', '--no-verify', '-m', 'feat: b'] })
		stageIn({ root: lot.worktree, files: { 'src/b2.ts': FILE } })
		const second = await runHookIn({ cwd: lot.worktree }).then(commitSetLineOf)

		expect({ first, second }).toEqual({
			first: 'ok: entry 2 of 3: feat: b',
			second: 'ok: entry 2 of 3: feat: b',
		})
	})

	it('a first commit (no HEAD) on a lot branch -> skip commit-set', async () => {
		const lot = commitSetLotOf()
		const orphan = join(temporaryFolder('dialecte-orphan-'), 'orphan')
		writeStoreLot({
			workspace: lot.workspace,
			name: '0003-repo-orphan',
			scope: ['src/a1.ts', 'package.json'],
			branch: 'feat/orphan',
		})
		git({
			root: lot.root,
			args: ['worktree', 'add', '-q', '--orphan', '-b', 'feat/orphan', orphan],
		})
		stageIn({
			root: orphan,
			files: { 'src/a1.ts': FILE, 'package.json': manifestOf({ counter: lot.counter }) },
		})

		await expect(runHookIn({ cwd: orphan }).then(commitSetLineOf)).resolves.toBe(
			'skip: a first commit: no lot base to judge the commit set against',
		)
	})
})

describe('gate --hook - the commit-set step in a hand-over run', { timeout: 240_000 }, () => {
	const REUSED = { pid: process.ppid, startTime: 'Thu Jan  1 00:00:00 1970' }
	const SKIP = 'skip: a hand-over commit: the reviewed folder holds its own commit list'
	const UNCONFIRMED = `^FAIL: could not confirm writer ${process.ppid}: .+; run again$`
	it.each([
		{
			title: 'a hand-over marker, a live run of this process: skip',
			expected: { exitCode: 0, line: SKIP },
		},
		{
			title: 'a hand-over marker, a reused pid: the commit set is judged',
			marker: REUSED,
			expected: { exitCode: 1, line: expect.stringMatching(/^FAIL: .*cut in two/) },
		},
		{
			title: 'a hand-over marker, a pid that runs, no start recorded: unconfirmed',
			marker: { pid: process.ppid },
			expected: { exitCode: 1, line: expect.stringMatching(new RegExp(UNCONFIRMED)) },
		},
	])('$title', async ({ marker, expected }) => {
		const lot = commitSetLotOf()
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE, 'src/b1.ts': FILE } })
		writeFiles({ root: lot.worktree, files: { 'src/b2.ts': FILE, 'src/c.ts': FILE } })
		startHandoverRunIn(lot, marker)
		await expect(runHookIn({ cwd: lot.worktree }).then(lineViewOf)).resolves.toEqual(expected)
	})
})

describe(
	'gate --hook - the commit-set step on real deletions, renames and overlapping briefs',
	{ timeout: 240_000 },
	() => {
		it('entry a staged as a deletion of its committed file, entries b and c written -> ok commit-set, entry 1 of 3', async () => {
			const lot = commitSetLotOf({ baseFiles: { 'src/a1.ts': FILE } })
			git({ root: lot.worktree, args: ['rm', '-q', '--', 'src/a1.ts'] })
			writeFiles({ root: lot.worktree, files: LATER_ENTRIES })

			await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
				exitCode: 0,
				line: 'ok: entry 1 of 3: feat: a',
				failedAt: [],
			})
		})

		it("a rename of entry b's committed file into entry c's file, b's other file left out -> FAIL commit-set (split) naming the file left", async () => {
			const lot = commitSetLotOf({ baseFiles: { 'src/b1.ts': FILE } })
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
			git({ root: lot.worktree, args: ['mv', 'src/b1.ts', 'src/c.ts'] })
			writeFiles({ root: lot.worktree, files: { 'src/b2.ts': FILE } })

			await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
				exitCode: 1,
				line: 'FAIL: entry 2 of the commit list is cut in two: src/b2.ts left out',
				failedAt: ['gate --hook: failed at commit-set'],
			})
		})

		it('a stored brief whose entries overlap, every file staged -> ok commit-set, whole commit', async () => {
			const lot = commitSetLotOf({
				entries: [
					{ paths: ['src/in.ts', 'src/a1.ts'], message: 'feat: a' },
					{ paths: ['src/'], message: 'feat: all of src' },
				],
			})
			stageIn({ root: lot.worktree, files: WHOLE_FILES })

			await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
				exitCode: 0,
				line: 'ok: whole commit',
				failedAt: [],
			})
		})

		it('entries a and b sharing src/in.ts, a partial commit -> FAIL commit-set naming the shared path and both entries', async () => {
			const lot = commitSetLotOf({
				entries: [
					{ paths: ['src/in.ts', 'src/a1.ts'], message: 'feat: a' },
					{ paths: ['src/'], message: 'feat: all of src' },
				],
			})
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
			writeFiles({ root: lot.worktree, files: { 'src/b1.ts': FILE } })

			await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
				exitCode: 1,
				line: 'FAIL: src/in.ts is in entries 1 and 2 of the commit list: commit everything, or fix the brief',
				failedAt: ['gate --hook: failed at commit-set'],
			})
		})

		it('a path staged changed, then written back to the lot base on disk -> FAIL commit-set (reverted) naming entry and path', async () => {
			const lot = commitSetLotOf({ baseFiles: { 'src/a1.ts': FILE } })
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': 'export const file = 2\n' } })
			writeFiles({ root: lot.worktree, files: { 'src/a1.ts': FILE, 'src/b1.ts': FILE } })

			await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
				exitCode: 1,
				line: 'FAIL: entry 1 of the commit list: src/a1.ts staged in a state the disk does not hold (on disk as the lot base)',
				failedAt: ['gate --hook: failed at commit-set'],
			})
		})
	},
)

describe('gate --hook - the commit-set step and the sync outputs', { timeout: 240_000 }, () => {
	it("an untracked file a skills sync wrote inside entry a's folder, left out of the commit -> ok commit-set, entry 1 of 2", async () => {
		const lot = commitSetLotOf({
			entries: [
				{ paths: ['src/in.ts', 'src/a1.ts', '.agents/skills/'], message: 'feat: a' },
				{ paths: ['src/b1.ts'], message: 'feat: b' },
			],
			baseFiles: { '.gitignore': 'node_modules\n.agents/skills/.dialecte-skills.json\n' },
		})
		writeFiles({
			root: lot.worktree,
			files: {
				'.agents/skills/.dialecte-skills.json': `${JSON.stringify({ installed: ['demo'], versions: {} })}\n`,
				'.agents/skills/demo/SKILL.md': '---\nname: demo\n---\n',
				'src/b1.ts': FILE,
			},
		})
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })

		await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
			exitCode: 0,
			line: 'ok: entry 1 of 2: feat: a',
			failedAt: [],
		})
	})
})

describe(
	'gate --hook - the commit-set step on a record in scope and on a repository with no base branch',
	{ timeout: 240_000 },
	() => {
		it('a whole commit whose scope covers the staged .dialecte/ record -> ok whole commit', async () => {
			const lot = commitSetLotOf({
				entries: [
					{ paths: ['src/in.ts', 'src/a1.ts', '.dialecte/'], message: 'feat: a' },
					{ paths: ['src/b1.ts'], message: 'feat: b' },
				],
			})
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE, 'src/b1.ts': FILE } })
			writeFiles({ root: lot.worktree, files: { '.dialecte/mutation-records.json': '{}\n' } })
			git({ root: lot.worktree, args: ['add', '-f', '.dialecte/mutation-records.json'] })

			await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
				exitCode: 0,
				line: 'ok: whole commit',
				failedAt: [],
			})
		})

		it('entry a and its staged .dialecte/ record committed, entry b left -> ok commit-set, entry 1 of 2', async () => {
			const lot = commitSetLotOf({
				entries: [
					{ paths: ['src/in.ts', 'src/a1.ts', '.dialecte/'], message: 'feat: a' },
					{ paths: ['src/b1.ts'], message: 'feat: b' },
				],
			})
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
			writeFiles({
				root: lot.worktree,
				files: { '.dialecte/mutation-records.json': '{}\n', 'src/b1.ts': FILE },
			})
			git({ root: lot.worktree, args: ['add', '-f', '.dialecte/mutation-records.json'] })

			await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
				exitCode: 0,
				line: 'ok: entry 1 of 2: feat: a',
				failedAt: [],
			})
		})

		it('a partial commit in a repository with no base branch left (main renamed, no origin) -> FAIL commit-set, no base branch', async () => {
			const lot = commitSetLotOf()
			git({ root: lot.root, args: ['branch', '-m', 'main', 'trunk'] })
			git({ root: lot.root, args: ['remote', 'remove', 'origin'] })
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
			writeFiles({ root: lot.worktree, files: LATER_ENTRIES })

			await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toEqual({
				exitCode: 1,
				line: 'FAIL: no base branch: a partial commit cannot be judged (src/b1.ts, src/b2.ts, src/c.ts left out, the first in entry 2)',
				failedAt: ['gate --hook: failed at commit-set'],
			})
		})
	},
)
