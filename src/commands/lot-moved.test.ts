/** `lot moved <from> <to>`: the lot file's `moved` entries, written through the verb, never by hand. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotCommand } from '../../test/lot-command.ts'
import { A4B_LABEL, A4_LABEL } from '../../test/retire-lot.constants.ts'
import { strandedLotOf } from '../../test/retire-lot.ts'
import { initializeRepository, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

const OLD_CASE = 'src/a.test.ts::a > one'
const NEW_CASE = 'src/b.test.ts::a > one'

/** A package folder whose lot declaration is `declaration`. */
function declaredPackage(declaration: unknown): string {
	return initializeRepository({
		root: temporaryFolder('dialecte-lot-moved-'),
		files: {
			'package.json': '{}\n',
			'.dialecte/lot.json': `${JSON.stringify(declaration, null, '\t')}\n`,
		},
	})
}

function declarationOf(root: string): unknown {
	return JSON.parse(readFileSync(join(root, '.dialecte', 'lot.json'), 'utf8'))
}

const REASON = 'the test-rule split'

// the lot workspaces stub XDG_STATE_HOME into the test's folder (createBriefWorkspace); restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('dialecte lot moved', () => {
	it.each([{ form: 'a file and a glob', from: 'src/a.test.ts', to: 'src/a-*.test.ts' }])(
		'moved <from> <to> <reason> of $form → a { from, to, reason } entry, the rest kept',
		({ from, to }) => {
			const root = declaredPackage({ tdd: 'exempt: a rename' })

			expect(runLot({ cwd: root, argv: ['moved', from, to, REASON] }).exitCode).toBe(0)

			expect(declarationOf(root)).toEqual({
				tdd: 'exempt: a rename',
				moved: [{ from, to, reason: REASON }],
			})
		},
	)

	it(
		'moved <from> <to> <reason> of two cases, through runLotCommand, the from holding a red → a { from, to, reason } entry, the rest kept',
		{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
		async () => {
			const stranded = await strandedLotOf({ accepted: false })
			const root = stranded.lot.worktree
			writeFiles({
				root,
				files: { '.dialecte/lot.json': `${JSON.stringify({ tdd: 'exempt: a rename' })}\n` },
			})

			const moved = await lotCommand({ cwd: root, argv: ['moved', A4_LABEL, A4B_LABEL, REASON] })

			expect({ exitCode: moved.exitCode, declaration: declarationOf(root) }).toEqual({
				exitCode: 0,
				declaration: {
					tdd: 'exempt: a rename',
					moved: [{ from: A4_LABEL, to: A4B_LABEL, reason: REASON }],
				},
			})
		},
	)

	it('a second file moved into the same file → both entries kept; the same pair again → its reason replaced, no duplicate', () => {
		const root = declaredPackage({
			moved: [{ from: 'src/a.test.ts', to: 'src/c.test.ts', reason: REASON }],
		})

		runLot({ cwd: root, argv: ['moved', 'src/b.test.ts', 'src/c.test.ts', REASON] })
		runLot({ cwd: root, argv: ['moved', 'src/a.test.ts', 'src/c.test.ts', 'a better reason'] })

		expect(declarationOf(root)).toEqual({
			moved: [
				{ from: 'src/a.test.ts', to: 'src/c.test.ts', reason: 'a better reason' },
				{ from: 'src/b.test.ts', to: 'src/c.test.ts', reason: REASON },
			],
		})
	})

	it('a glob as from → refused: the cases moved from one file, nothing written', () => {
		const root = declaredPackage({})

		expect(
			runLot({ cwd: root, argv: ['moved', 'src/a-*.test.ts', 'src/b.test.ts', REASON] }),
		).toEqual({
			exitCode: 2,
			output: 'lot: moved takes the file the cases moved from, not a glob: "src/a-*.test.ts"',
		})
		expect(declarationOf(root)).toEqual({})
	})

	it('a case moved to a file → refused: both name cases, or both name files, nothing written', () => {
		const root = declaredPackage({})

		expect(runLot({ cwd: root, argv: ['moved', OLD_CASE, 'src/b.test.ts', REASON] })).toEqual({
			exitCode: 2,
			output: `lot: moved takes two cases (<file>::<name>) or a file and a file or glob, not "${OLD_CASE}" and "src/b.test.ts"`,
		})
		expect(declarationOf(root)).toEqual({})
	})

	it('moved --remove <from> <to> → that entry dropped, another into the same file kept', () => {
		const root = declaredPackage({
			moved: [
				{ from: 'src/a.test.ts', to: 'src/c.test.ts', reason: REASON },
				{ from: 'src/b.test.ts', to: 'src/c.test.ts', reason: REASON },
			],
		})

		expect(
			runLot({ cwd: root, argv: ['moved', '--remove', 'src/a.test.ts', 'src/c.test.ts'] }).exitCode,
		).toBe(0)

		expect(declarationOf(root)).toEqual({
			moved: [{ from: 'src/b.test.ts', to: 'src/c.test.ts', reason: REASON }],
		})
	})

	it('moved --remove whose words, joined, spell another entry → refused, nothing written: from and to compare apart', () => {
		const declaration = {
			moved: [{ from: 'src/x y.test.ts', to: 'src/z.test.ts', reason: REASON }],
		}
		const root = declaredPackage(declaration)

		const result = runLot({
			cwd: root,
			argv: ['moved', '--remove', 'src/x', 'y.test.ts src/z.test.ts'],
		})

		expect(result.exitCode).toBe(1)
		expect(declarationOf(root)).toEqual(declaration)
	})

	it.each([
		{ words: 'one word', argv: ['moved', OLD_CASE] },
		{ words: 'no reason', argv: ['moved', OLD_CASE, NEW_CASE] },
	])('moved with $words → usage, exit 2', ({ argv }) => {
		const root = declaredPackage({})

		expect(runLot({ cwd: root, argv })).toEqual({
			exitCode: 2,
			output: renderLotUsage(),
		})
	})
})
