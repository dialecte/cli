/**
 * `gate --commit-msg <file>` judges the subject git records (the first paragraph, its lines joined by a space, only
 * git's own whitespace trimmed), and a refusal names the cleanup it read and where from.
 */
import { declaredLot, indexFileOf, judge, refusedOf, viewOf } from '../../test/commit-msg-judge.ts'
import { git } from '../../test/scratch-repository.ts'

import { describe, expect, it } from 'vitest'

const SCISSORS = '# ------------------------ >8 ------------------------'
const EDITOR_WHY = "git's default with an editor (GIT_EDITOR not ':')"

type SubjectRow = {
	title: string
	text: string
	exitCode: number
	output: string
}

describe('gate --commit-msg - the subject git records', { timeout: 240_000 }, () => {
	const ROWS: SubjectRow[] = [
		{
			title:
				'a two-line first paragraph against its entry (H1) -> exit 1 naming the joined subject',
			text: 'feat: a\nmore\n',
			exitCode: 1,
			output: refusedOf({ title: 'feat: a more', mode: 'strip', why: EDITOR_WHY }),
		},
		{
			title: 'a first paragraph that joins to the entry (H2) -> exit 0',
			text: 'feat:\na\n',
			exitCode: 0,
			output: '',
		},
		{
			title: 'a no-break space after the title (H2b) -> exit 1, git keeps it in the subject',
			text: 'feat: a\u00a0\n',
			exitCode: 1,
			output: refusedOf({ title: 'feat: a\u00a0', mode: 'strip', why: EDITOR_WHY }),
		},
		{
			title:
				'a comment line inside the first paragraph, an editor (H3b) -> exit 1, git strips it and joins',
			text: 'feat: a\n# c\nmore\n',
			exitCode: 1,
			output: refusedOf({ title: 'feat: a more', mode: 'strip', why: EDITOR_WHY }),
		},
	]

	for (const row of ROWS)
		it(row.title, async () => {
			const lot = declaredLot()

			await expect(judge({ cwd: lot.worktree, text: row.text }).then(viewOf)).resolves.toEqual({
				exitCode: row.exitCode,
				output: row.output,
			})
		})
})

describe(
	'gate --commit-msg - the scissors line and the cleanup clause',
	{ timeout: 240_000 },
	() => {
		it('commit.cleanup=scissors without an editor (H4) -> exit 1, git keeps the scissors line in the subject', async () => {
			const lot = declaredLot()
			git({ root: lot.worktree, args: ['config', 'commit.cleanup', 'scissors'] })

			await expect(
				judge({ cwd: lot.worktree, text: `${SCISSORS}\nfeat: a\n`, gitEditor: ':' }).then(viewOf),
			).resolves.toEqual({
				exitCode: 1,
				output: refusedOf({
					title: `${SCISSORS} feat: a`,
					mode: 'whitespace',
					why: 'commit.cleanup=scissors, scissors only with an editor (GIT_EDITOR=:)',
				}),
			})
		})

		it('commit.cleanup=scissors, an editor, a scissors line ending the file (H4b) -> exit 1, git keeps the line', async () => {
			const lot = declaredLot()
			git({ root: lot.worktree, args: ['config', 'commit.cleanup', 'scissors'] })

			await expect(
				judge({ cwd: lot.worktree, text: `feat: a\n${SCISSORS}` }).then(viewOf),
			).resolves.toEqual({
				exitCode: 1,
				output: refusedOf({
					title: `feat: a ${SCISSORS}`,
					mode: 'scissors',
					why: 'commit.cleanup=scissors',
				}),
			})
		})

		it("no GIT_EDITOR, the worktree's index given, another title (H5) -> exit 1, the clause names the editor signal", async () => {
			const lot = declaredLot()

			await expect(
				judge({
					cwd: lot.worktree,
					text: 'feat: other\n',
					gitEditor: null,
					indexFile: indexFileOf(lot.worktree),
				}).then(viewOf),
			).resolves.toEqual({
				exitCode: 1,
				output: refusedOf({ title: 'feat: other', mode: 'strip', why: EDITOR_WHY }),
			})
		})
	},
)
