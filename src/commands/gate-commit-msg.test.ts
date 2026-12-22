/**
 * `gate --commit-msg <file>` (P-H): the commit-msg hook's judge. On a commit of a lot's branch that the brief's commit
 * list declares, the title of the message (as git will record it) must be the entry's message; a whole commit, a
 * commit the list refuses (`pre-commit` judged it), a branch no lot names, a throwaway, a terminal lot, a first commit
 * and a merge in progress pass whatever the title.
 */
import { copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeStoreLot } from '../../test/brief-workspace.ts'
import { FILE, WHOLE_FILES } from '../../test/commit-set-lot.constants.ts'
import { commitSetLotOf, startHandoverRunIn } from '../../test/commit-set-lot.ts'
import { runCliProcess } from '../../test/forged-cli-run.ts'
import { createHookPackage } from '../../test/gate-hook.ts'
import { addRoundOf, cancelLot } from '../../test/landing-lot.ts'
import { manifestOf, stageIn } from '../../test/scope-guard-lot.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { runGate } from './gate.ts'

import { describe, expect, it } from 'vitest'

import type { ScopeGuardLot } from '../../test/scope-guard-lot.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

/** The message file git would hand the hook: `text` in a folder of its own. */
function messageFileOf(text: string): string {
	const file = join(temporaryFolder('dialecte-message-'), 'COMMIT_EDITMSG')
	writeFileSync(file, text)
	return file
}

/** `gate --commit-msg` in `cwd` for a message holding `text`. */
function judge(params: {
	cwd: string
	text: string
	indexFile?: string
	/** The `GIT_EDITOR` git handed the hook: `'vi'` (an editor commit) when left out, `null` for none given. */
	gitEditor?: string | null
}): Promise<CommandResult> {
	const gitEditor = params.gitEditor === undefined ? 'vi' : params.gitEditor
	return runGate({
		cwd: params.cwd,
		argv: ['--commit-msg', messageFileOf(params.text)],
		...(params.indexFile !== undefined && { indexFile: params.indexFile }),
		...(gitEditor !== null && { gitEditor }),
	})
}

/** A lot with entry a staged and entries b and c left out: the commit the list declares as entry 1 of 3. */
function declaredLot(): ScopeGuardLot {
	const lot = commitSetLotOf()
	stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE } })
	writeFiles({
		root: lot.worktree,
		files: { 'src/b1.ts': FILE, 'src/b2.ts': FILE, 'src/c.ts': FILE },
	})
	return lot
}

/** The exit and the whole output of a result, what a row compares. */
function viewOf(result: CommandResult): { exitCode: number; output: string } {
	return { exitCode: result.exitCode, output: result.output }
}

describe('gate --commit-msg - a commit the commit list declares', { timeout: 240_000 }, () => {
	type TitleRow = { title: string; text: string }

	const PASSING: TitleRow[] = [
		{ title: "the entry's message as the whole message", text: 'feat: a\n' },
		{ title: "the entry's message and a body", text: 'feat: a\n\nwhat it does and why\n' },
		{ title: 'blank lines before the title', text: '\n\n\nfeat: a\n' },
		{ title: 'comment lines before the title', text: '# a comment\n# another\nfeat: a\n' },
		{ title: 'trailing spaces after the title', text: 'feat: a   \n' },
		{
			title: 'a commit -v scissors section after the title',
			text: 'feat: a\n\n# ------------------------ >8 ------------------------\n# not part of the message\ndiff --git a/x b/x\n',
		},
	]

	for (const row of PASSING)
		it(`${row.title} -> exit 0`, async () => {
			const lot = declaredLot()

			await expect(judge({ cwd: lot.worktree, text: row.text }).then(viewOf)).resolves.toEqual({
				exitCode: 0,
				output: '',
			})
		})

	it('a configured commit.cleanup=verbatim keeps a comment line as the title -> the title is read as git records it', async () => {
		const lot = declaredLot()
		git({ root: lot.worktree, args: ['config', 'commit.cleanup', 'verbatim'] })

		await expect(
			judge({ cwd: lot.worktree, text: '# a comment\nfeat: a\n' }).then(viewOf),
		).resolves.toEqual({
			exitCode: 1,
			output:
				"gate --commit-msg: the title is `# a comment`, entry 1 of 3 of the brief's commit list is committed here; expected: feat: a",
		})
	})

	it("another first line -> exit 1 naming the expected message and the entry's place", async () => {
		const lot = declaredLot()

		await expect(
			judge({ cwd: lot.worktree, text: 'feat: something else\n' }).then(viewOf),
		).resolves.toEqual({
			exitCode: 1,
			output:
				"gate --commit-msg: the title is `feat: something else`, entry 1 of 3 of the brief's commit list is committed here; expected: feat: a",
		})
	})

	it('a fixup! title -> exit 1: amend is the route', async () => {
		const lot = declaredLot()

		await expect(
			judge({ cwd: lot.worktree, text: 'fixup! feat: a\n' }).then(viewOf),
		).resolves.toEqual({
			exitCode: 1,
			output:
				"gate --commit-msg: the title is `fixup! feat: a`, entry 1 of 3 of the brief's commit list is committed here; expected: feat: a",
		})
	})

	it('a wrong title behind blank and comment lines still fails', async () => {
		const lot = declaredLot()

		await expect(
			judge({ cwd: lot.worktree, text: '\n# a comment\nfeat: other\n' }).then(viewOf),
		).resolves.toEqual({
			exitCode: 1,
			output:
				"gate --commit-msg: the title is `feat: other`, entry 1 of 3 of the brief's commit list is committed here; expected: feat: a",
		})
	})

	it('the temporary index git hands the hook (git commit <path>, -a) -> the verdict names the entry that index holds', async () => {
		const lot = declaredLot()
		const temporaryIndex = join(temporaryFolder('dialecte-index-'), 'index')
		copyFileSync(indexFileOf(lot.worktree), temporaryIndex)
		// the worktree's own index now holds every entry (a whole commit); the temporary one still holds entry a
		stageIn({ root: lot.worktree, files: WHOLE_FILES })

		await expect(
			judge({ cwd: lot.worktree, text: 'feat: other\n', indexFile: temporaryIndex }).then(viewOf),
		).resolves.toMatchObject({ exitCode: 1, output: expect.stringContaining('entry 1 of 3') })
	})
})

/** The path of the index of the worktree `root`. */
function indexFileOf(root: string): string {
	return git({ root, args: ['rev-parse', '--path-format=absolute', '--git-path', 'index'] }).trim()
}

describe('gate --commit-msg - the call', { timeout: 240_000 }, () => {
	it('no file given -> exit 2, the usage refusal naming the option', async () => {
		const lot = commitSetLotOf()

		const result = await runGate({ cwd: lot.worktree, argv: ['--commit-msg'] }).then(viewOf)

		expect({
			exitCode: result.exitCode,
			reason: result.output.split('\n')[0],
			usage: result.output.split('\n').includes('  dialecte gate --commit-msg <file>'),
		}).toEqual({
			exitCode: 2,
			reason: 'gate: --commit-msg needs a value',
			usage: true,
		})
	})
})

describe('gate --commit-msg - the commits it leaves to pre-commit', { timeout: 240_000 }, () => {
	it('a whole commit, whatever the title -> exit 0', async () => {
		const lot = commitSetLotOf()
		stageIn({ root: lot.worktree, files: WHOLE_FILES })

		await expect(
			judge({ cwd: lot.worktree, text: 'anything at all\n' }).then(viewOf),
		).resolves.toEqual({ exitCode: 0, output: '' })
	})

	it('a partial commit the list refuses (an entry cut in two) -> exit 0, pre-commit judged it', async () => {
		const lot = commitSetLotOf()
		stageIn({ root: lot.worktree, files: { 'src/a1.ts': FILE, 'src/b1.ts': FILE } })
		writeFiles({ root: lot.worktree, files: { 'src/b2.ts': FILE, 'src/c.ts': FILE } })

		await expect(judge({ cwd: lot.worktree, text: 'anything\n' }).then(viewOf)).resolves.toEqual({
			exitCode: 0,
			output: '',
		})
	})

	it('a branch no lot names -> exit 0', async () => {
		const { root } = createHookPackage()
		writeFiles({ root, files: { 'src/a.ts': 'export const a = 2\n', 'src/c.ts': FILE } })
		git({ root, args: ['add', '--', 'src/a.ts'] })

		await expect(judge({ cwd: root, text: 'anything\n' }).then(viewOf)).resolves.toEqual({
			exitCode: 0,
			output: '',
		})
	})

	it('a review throwaway -> exit 0', async () => {
		const lot = commitSetLotOf()
		const throwaway = addRoundOf({ lot, round: 1 })
		stageIn({ root: throwaway, files: { 'src/a1.ts': FILE } })
		writeFiles({ root: throwaway, files: { 'src/b1.ts': FILE } })

		await expect(judge({ cwd: throwaway, text: 'anything\n' }).then(viewOf)).resolves.toEqual({
			exitCode: 0,
			output: '',
		})
	})

	it("a canceled lot's kept worktree -> exit 0", async () => {
		const lot = declaredLot()
		cancelLot(lot)

		await expect(judge({ cwd: lot.worktree, text: 'anything\n' }).then(viewOf)).resolves.toEqual({
			exitCode: 0,
			output: '',
		})
	})

	it('a merge in progress -> exit 0', async () => {
		const lot = commitSetLotOf()
		git({ root: lot.worktree, args: ['merge', '-q', '--no-ff', '--no-commit', 'main'] })

		await expect(judge({ cwd: lot.worktree, text: 'anything\n' }).then(viewOf)).resolves.toEqual({
			exitCode: 0,
			output: '',
		})
	})
})

describe('gate --commit-msg - the command line', { timeout: 240_000 }, () => {
	it('a message file that cannot be read -> exit 2 naming it', async () => {
		const lot = declaredLot()
		const missing = join(temporaryFolder('dialecte-missing-'), 'COMMIT_EDITMSG')

		await expect(
			runGate({ cwd: lot.worktree, argv: ['--commit-msg', missing] }).then(viewOf),
		).resolves.toEqual({
			exitCode: 2,
			output: `gate --commit-msg: cannot read the message file ${missing}`,
		})
	})

	const OTHER_MODES = ['--hook', '--fast', '--full', '--release']

	for (const flag of OTHER_MODES)
		it(`--commit-msg beside ${flag} -> the usage refusal, exit 2, nothing runs`, async () => {
			const lot = declaredLot()

			await expect(
				runGate({
					cwd: lot.worktree,
					argv: ['--commit-msg', messageFileOf('feat: a\n'), flag],
				}).then(viewOf),
			).resolves.toEqual({
				exitCode: 2,
				output: 'gate: --commit-msg runs alone, not with --hook, --fast, --full or --release',
			})
		})
})

describe(
	'gate --commit-msg - the title as git records it, and the commits it leaves alone',
	{
		timeout: 240_000,
	},
	() => {
		type ConfigRow = {
			title: string
			config: [string, string]
			text: string
			exitCode: number
			output: string
		}
		function REFUSED(title: string): string {
			return `gate --commit-msg: the title is \`${title}\`, entry 1 of 3 of the brief's commit list is committed here; expected: feat: a`
		}

		const CONFIG_ROWS: ConfigRow[] = [
			{
				title: 'core.commentChar=; strips a ; comment line before the title -> exit 0',
				config: ['core.commentChar', ';'],
				text: '; a comment\nfeat: a\n',
				exitCode: 0,
				output: '',
			},
			{
				title: 'core.commentChar=; keeps a # line as the title -> exit 1 naming it',
				config: ['core.commentChar', ';'],
				text: '# not a comment here\nfeat: a\n',
				exitCode: 1,
				output: REFUSED('# not a comment here'),
			},
			{
				title: 'commit.cleanup=whitespace keeps a comment line as the title -> exit 1 naming it',
				config: ['commit.cleanup', 'whitespace'],
				text: '# kept\nfeat: a\n',
				exitCode: 1,
				output: REFUSED('# kept'),
			},
			{
				title: 'commit.cleanup=scissors keeps a comment line as the title -> exit 1 naming it',
				config: ['commit.cleanup', 'scissors'],
				text: '# kept\nfeat: a\n',
				exitCode: 1,
				output: REFUSED('# kept'),
			},
			{
				title: 'commit.cleanup=strip strips a comment line before the title -> exit 0',
				config: ['commit.cleanup', 'strip'],
				text: '# stripped\nfeat: a\n',
				exitCode: 0,
				output: '',
			},
		]

		for (const row of CONFIG_ROWS)
			it(row.title, async () => {
				const lot = declaredLot()
				git({ root: lot.worktree, args: ['config', row.config[0], row.config[1]] })

				await expect(judge({ cwd: lot.worktree, text: row.text }).then(viewOf)).resolves.toEqual({
					exitCode: row.exitCode,
					output: row.output,
				})
			})

		const SEQUENCER_STATES = ['REVERT_HEAD', 'CHERRY_PICK_HEAD']

		for (const state of SEQUENCER_STATES)
			it(`a git-generated title while ${state} is set -> exit 0: a revert or cherry-pick is no lot commit`, async () => {
				const lot = declaredLot()
				const file = git({
					root: lot.worktree,
					args: ['rev-parse', '--path-format=absolute', '--git-path', state],
				}).trim()
				const head = git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim()
				writeFileSync(file, `${head}\n`)

				await expect(
					judge({ cwd: lot.worktree, text: 'Revert "feat: x"\n\nThis reverts commit abc.\n' }).then(
						viewOf,
					),
				).resolves.toEqual({ exitCode: 0, output: '' })
			})

		it("a simulated lot's branch, a title its list does not declare -> exit 0: the simulated lot is skipped", async () => {
			const lot = commitSetLotOf()
			writeStoreLot({
				workspace: lot.workspace,
				name: '0002-repo-simulated',
				scope: ['src/a1.ts', 'src/b1.ts'],
				branch: 'feat/simulated',
				repository: lot.root,
				base: { ref: 'main', commit: lot.repository.cut },
				brief: {
					lots: [
						{ paths: ['src/a1.ts'], message: 'feat: a' },
						{ paths: ['src/b1.ts'], message: 'feat: b' },
					],
				},
				simulated: true,
			})
			const worktree = join(temporaryFolder('dialecte-simulated-branch-'), 'simulated')
			git({
				root: lot.root,
				args: ['worktree', 'add', '-q', '-b', 'feat/simulated', worktree, 'main'],
			})
			stageIn({ root: worktree, files: { 'src/a1.ts': FILE } })
			writeFiles({ root: worktree, files: { 'src/b1.ts': FILE } })

			await expect(judge({ cwd: worktree, text: 'feat: wrong\n' }).then(viewOf)).resolves.toEqual({
				exitCode: 0,
				output: '',
			})
		})

		it('a first commit (no HEAD) on a lot branch -> exit 0', async () => {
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

			await expect(judge({ cwd: orphan, text: 'anything\n' }).then(viewOf)).resolves.toEqual({
				exitCode: 0,
				output: '',
			})
		})
	},
)

describe('gate --commit-msg - a hand-over run commit', { timeout: 240_000 }, () => {
	it("a title the commit list does not declare, a hand-over run alive -> exit 0: the reviewed folder holds the commit's own list", async () => {
		const lot = declaredLot()
		startHandoverRunIn(lot)

		await expect(
			runGate({
				cwd: lot.worktree,
				argv: ['--commit-msg', messageFileOf('feat(read): read answers one\n')],
			}).then(viewOf),
		).resolves.toEqual({ exitCode: 0, output: '' })
	})
})

describe('gate --commit-msg - the message source git handed the hook', { timeout: 240_000 }, () => {
	const TEXT = '# x\nfeat: a\n'

	it("GIT_EDITOR ':' (-m, -F, -C), a # line above the title -> exit 1 naming it: nothing strips it", async () => {
		const lot = declaredLot()

		await expect(
			judge({ cwd: lot.worktree, text: TEXT, gitEditor: ':' }).then(viewOf),
		).resolves.toEqual({
			exitCode: 1,
			output:
				"gate --commit-msg: the title is `# x`, entry 1 of 3 of the brief's commit list is committed here; expected: feat: a",
		})
	})

	it('commit.cleanup set to a value git does not know (Strip), GIT_EDITOR vi, a # line above the title -> exit 1 naming it: nothing strips it', async () => {
		const lot = declaredLot()
		git({ root: lot.worktree, args: ['config', 'commit.cleanup', 'Strip'] })

		await expect(
			judge({ cwd: lot.worktree, text: TEXT, gitEditor: 'vi' }).then(viewOf),
		).resolves.toEqual({
			exitCode: 1,
			output:
				"gate --commit-msg: the title is `# x`, entry 1 of 3 of the brief's commit list is committed here; expected: feat: a",
		})
	})

	it('GIT_EDITOR vi, a # line above the title -> exit 0: an editor strips it', async () => {
		const lot = declaredLot()

		await expect(
			judge({ cwd: lot.worktree, text: TEXT, gitEditor: 'vi' }).then(viewOf),
		).resolves.toEqual({ exitCode: 0, output: '' })
	})

	it("no GIT_EDITOR, the worktree's index given -> exit 0: an editor ran", async () => {
		const lot = declaredLot()

		await expect(
			judge({
				cwd: lot.worktree,
				text: TEXT,
				gitEditor: null,
				indexFile: indexFileOf(lot.worktree),
			}).then(viewOf),
		).resolves.toEqual({ exitCode: 0, output: '' })
	})

	it('no GIT_EDITOR and no index file (a hand run), a # line above the title -> exit 1 naming it', async () => {
		const lot = declaredLot()

		await expect(
			judge({ cwd: lot.worktree, text: TEXT, gitEditor: null }).then(viewOf),
		).resolves.toEqual({
			exitCode: 1,
			output:
				"gate --commit-msg: the title is `# x`, entry 1 of 3 of the brief's commit list is committed here; expected: feat: a",
		})
	})

	it('the cli process given GIT_EDITOR=vi, a # line above the title -> exit 0: the process hands the value on', async () => {
		const lot = declaredLot()

		const run = await runCliProcess({
			argv: ['gate', '--commit-msg', messageFileOf(TEXT)],
			cwd: lot.worktree,
			timeout: 120_000,
			env: { GIT_EDITOR: 'vi' },
		})

		expect({ exitCode: run.exitCode, stdout: run.stdout.trim() }).toEqual({
			exitCode: 0,
			stdout: '',
		})
	})
})
