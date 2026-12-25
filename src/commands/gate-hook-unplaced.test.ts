/**
 * `gate --hook`'s commit-set step refuses a scoped path in no commit entry, first (SCE-1 D7): the refusal names each
 * path and the `lot brief` route (H7); a lot that adds a review file to its scope and appends an entry for it commits
 * entry by entry through real commits, each with its entry's title (H8).
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeStoreLot } from '../../test/brief-workspace.ts'
import { judge } from '../../test/commit-msg-judge.ts'
import { ENTRIES, FILE } from '../../test/commit-set-lot.constants.ts'
import { commitSetLineOf, commitSetLotOf } from '../../test/commit-set-lot.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import { addToScope, scopeGuardLotOf, stageIn } from '../../test/scope-guard-lot.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import {
	COMMIT_SET_PATH_SEPARATOR,
	COMMIT_SET_TEXTS,
} from '../lib/gate/hook-declared-commit.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import {
	COMMITTED_ROUTE,
	LATER_PATHS,
	LOOSE_A,
	LOOSE_FOLDER,
	LOOSE_Z,
	MOVE_REASON,
	MOVER,
	REVIEW_ENTRY,
	REVIEW_PATH,
	ROUTE_PHRASE,
	ROUTE_WORDS,
	WAY_OUT_WORDS,
} from './gate-hook-unplaced.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ScopeGuardLot } from '../../test/scope-guard-lot.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The files of entries b and c (`LATER_PATHS`), each holding `FILE`. */
function laterFilesOf(): Record<string, string> {
	return Object.fromEntries(LATER_PATHS.map((path) => [path, FILE]))
}

/** A lot whose brief holds the three entries of `ENTRIES` and whose scope also holds a folder no entry names. */
function unplacedLotOf(): ScopeGuardLot {
	const scope = [...ENTRIES.flatMap((entry) => entry.paths), LOOSE_FOLDER]
	const lot = scopeGuardLotOf({ scope })
	rmSync(lot.lotFolder, { recursive: true })
	writeStoreLot({
		workspace: { ...lot.workspace, commit: lot.repository.cut },
		name: lot.name,
		scope,
		branch: lot.branch,
		worktree: lot.worktree,
		repository: lot.root,
		base: { ref: 'main', commit: lot.repository.cut },
		brief: { lots: ENTRIES },
	})
	return lot
}

/** A `FAIL` commit-set line holding every word of `words`, in that order when `ordered`. */
function refusalHolding(params: { words: string[]; ordered: boolean }): RegExp {
	const escaped = params.words.map(escapedOf)
	if (params.ordered) return new RegExp(`^FAIL: .*${escaped.join('.*')}`)
	return new RegExp(`^${escaped.map((word) => `(?=.*${word})`).join('')}FAIL: `)
}

/** A line of the output holding every word of `words`. */
function lineHolding(params: { words: string[] }): RegExp {
	return new RegExp(`^${params.words.map((word) => `(?=.*${escapedOf(word)})`).join('')}.*$`, 'm')
}

function escapedOf(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** A hook run read for its exit, its commit-set line and its whole output. */
function viewOf(result: CommandResult): {
	exitCode: number
	line: string | undefined
	output: string
} {
	return {
		exitCode: result.exitCode,
		line: commitSetLineOf(result),
		output: result.output,
	}
}

describe('gate --hook - a scoped path in no commit entry (H7)', { timeout: 240_000 }, () => {
	type Row = {
		title: string
		change: (lot: ScopeGuardLot) => void
		line: RegExp
	}

	const ROWS: Row[] = [
		{
			title:
				'entry a staged, a new file in no entry left out -> FAIL naming it and the lot brief route',
			change: function leaveLooseFile(lot) {
				stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
				writeFiles({
					root: lot.worktree,
					files: { ...laterFilesOf(), [LOOSE_A]: FILE },
				})
			},
			line: refusalHolding({
				words: [LOOSE_A, ROUTE_PHRASE, ...ROUTE_WORDS],
				ordered: false,
			}),
		},
		{
			title:
				'two new files in no entry, one staged and one left -> FAIL naming both, sorted, then the route',
			change: function stageOneLooseFile(lot) {
				stageIn({
					root: lot.worktree,
					files: { 'src/a1.ts': FILE, [LOOSE_Z]: FILE },
				})
				writeFiles({
					root: lot.worktree,
					files: { ...laterFilesOf(), [LOOSE_A]: FILE },
				})
			},
			line: refusalHolding({
				words: [LOOSE_A, LOOSE_Z, ...ROUTE_WORDS],
				ordered: true,
			}),
		},
		{
			title: 'a whole commit holding a new file in no entry -> FAIL naming it, not a whole commit',
			change: (lot) =>
				stageIn({
					root: lot.worktree,
					files: { 'src/a1.ts': FILE, ...laterFilesOf(), [LOOSE_A]: FILE },
				}),
			line: refusalHolding({ words: [LOOSE_A, ROUTE_PHRASE], ordered: false }),
		},
		{
			title:
				"a path in no entry the lot's branch committed already -> FAIL naming it, place it into the last entry",
			change: function commitLooseFile(lot) {
				stageIn({ root: lot.worktree, files: { [LOOSE_A]: FILE } })
				git({
					root: lot.worktree,
					args: ['commit', '-q', '--no-verify', '-m', 'feat: loose'],
				})
				stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
				writeFiles({ root: lot.worktree, files: laterFilesOf() })
			},
			line: refusalHolding({ words: [LOOSE_A, COMMITTED_ROUTE], ordered: false }),
		},
	]

	it.each(ROWS)('$title', async ({ change, line }) => {
		const lot = unplacedLotOf()
		change(lot)

		await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toMatchObject({
			exitCode: 1,
			line: expect.stringMatching(line),
		})
	})

	type ExactRow = {
		title: string
		change: (lot: ScopeGuardLot) => void
		template: string
	}

	const EXACT_ROWS: ExactRow[] = [
		{
			title: 'a new file in no entry -> the unplaced line exact (unplaced)',
			change: ROWS[0].change,
			template: COMMIT_SET_TEXTS.unplaced,
		},
		{
			title:
				'a path in no entry the branch committed already -> the committed line exact (unplacedCommitted)',
			change: ROWS[3].change,
			template: COMMIT_SET_TEXTS.unplacedCommitted,
		},
	]

	it.each(EXACT_ROWS)('$title, with the way out printed under it', async ({ change, template }) => {
		const lot = unplacedLotOf()
		change(lot)

		await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toMatchObject({
			exitCode: 1,
			line: `FAIL: ${fillMessage({ template, values: { lot: lot.name, paths: LOOSE_A } })}`,
			output: expect.stringContaining(COMMIT_SET_TEXTS.unplacedWayOut),
		})
	})

	type ExactSeveralRow = ExactRow & {
		/** The paths the line names, sorted. */
		paths: string[]
	}

	const EXACT_SEVERAL_ROWS: ExactSeveralRow[] = [
		{
			title: 'two new files in no entry -> the line for several paths exact (unplacedEach)',
			change: ROWS[1].change,
			template: COMMIT_SET_TEXTS.unplacedEach,
			paths: [LOOSE_A, LOOSE_Z],
		},
		{
			title:
				'two paths in no entry the branch committed already -> the committed line for several paths exact (unplacedCommittedEach)',
			change: function commitTwoLooseFiles(lot) {
				stageIn({ root: lot.worktree, files: { [LOOSE_A]: FILE, [LOOSE_Z]: FILE } })
				git({
					root: lot.worktree,
					args: ['commit', '-q', '--no-verify', '-m', 'feat: loose'],
				})
				stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
				writeFiles({ root: lot.worktree, files: laterFilesOf() })
			},
			template: COMMIT_SET_TEXTS.unplacedCommittedEach,
			paths: [LOOSE_A, LOOSE_Z],
		},
	]

	it.each(EXACT_SEVERAL_ROWS)('$title', async ({ change, template, paths }) => {
		const lot = unplacedLotOf()
		change(lot)

		await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toMatchObject({
			exitCode: 1,
			line: `FAIL: ${fillMessage({
				template,
				values: { lot: lot.name, paths: paths.join(COMMIT_SET_PATH_SEPARATOR) },
			})}`,
		})
	})

	it('an unplaced refusal names the way out: the whole commit needs every path placed too', async () => {
		const lot = unplacedLotOf()
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
		writeFiles({
			root: lot.worktree,
			files: { ...laterFilesOf(), [LOOSE_A]: FILE },
		})

		await expect(runHookIn({ cwd: lot.worktree }).then(viewOf)).resolves.toMatchObject({
			line: expect.stringMatching(/^FAIL: /),
			output: expect.stringMatching(lineHolding({ words: WAY_OUT_WORDS })),
		})
	})
})

/** `lot brief <lot> --from <its stored brief with REVIEW_ENTRY appended> --by MOVER`, from the main checkout. */
function appendReviewEntry(lot: ScopeGuardLot): CommandResult {
	const stored = JSON.parse(readFileSync(join(lot.lotFolder, 'brief.json'), 'utf8')) as {
		lots: unknown[]
	}
	const from = join(temporaryFolder('dialecte-appended-brief-'), 'brief.json')
	writeFileSync(
		from,
		`${JSON.stringify({ ...stored, lots: [...stored.lots, REVIEW_ENTRY] }, null, 2)}\n`,
	)
	return runLot({
		cwd: lot.root,
		argv: ['brief', lot.name, '--from', from, '--by', MOVER, '--reason', MOVE_REASON],
	})
}

/** The commit-set line of a hook run on what `files` stage, then the commit of that index under `title` and its title's verdict. */
async function commitStep(params: {
	lot: ScopeGuardLot
	files: Record<string, string>
	title: string
}): Promise<{ line: string | undefined; title: number }> {
	const { lot, title } = params
	stageIn({ root: lot.worktree, files: params.files })
	const hooked = await runHookIn({ cwd: lot.worktree })
	const judged = await judge({ cwd: lot.worktree, text: `${title}\n` })
	git({
		root: lot.worktree,
		args: ['commit', '-q', '--no-verify', '-m', title],
	})
	return { line: commitSetLineOf(hooked), title: judged.exitCode }
}

describe(
	'gate --hook - a review file added after the start, moved into an appended entry (H8)',
	{ timeout: 240_000 },
	() => {
		it('3 entries started, the review file added to the scope then appended, four commits -> refused before the move, each entry after it', async () => {
			const lot = commitSetLotOf()
			writeFiles({
				root: lot.worktree,
				files: { 'src/a1.ts': FILE, ...laterFilesOf(), [REVIEW_PATH]: FILE },
			})
			addToScope({ lot, path: REVIEW_PATH })
			stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
			const refused = await runHookIn({ cwd: lot.worktree })
			const moved = appendReviewEntry(lot).exitCode
			const commits = [
				await commitStep({
					lot,
					files: { 'src/a1.ts': FILE },
					title: 'feat: a',
				}),
				await commitStep({
					lot,
					files: { 'src/b1.ts': FILE, 'src/b2.ts': FILE },
					title: 'feat: b',
				}),
				await commitStep({
					lot,
					files: { 'src/c.ts': FILE },
					title: 'feat: c',
				}),
				await commitStep({
					lot,
					files: { [REVIEW_PATH]: FILE },
					title: REVIEW_ENTRY.message,
				}),
			]

			expect({ before: commitSetLineOf(refused), moved, commits }).toEqual({
				before: expect.stringMatching(
					refusalHolding({ words: [REVIEW_PATH, ROUTE_PHRASE], ordered: false }),
				),
				moved: 0,
				commits: [
					{ line: 'ok: entry 1 of 4: feat: a', title: 0 },
					{ line: 'ok: entry 2 of 4: feat: b', title: 0 },
					{ line: 'ok: entry 3 of 4: feat: c', title: 0 },
					{ line: 'ok: whole commit', title: 0 },
				],
			})
		})
	},
)
