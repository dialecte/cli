/** `lot accept|revised|gone --remove <entry>`: a receipt leaves the lot declaration through its verb, never a hand edit. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotCommand } from '../../test/lot-command.ts'
import { initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { runLot } from './lot.ts'

import { describe, expect, it } from 'vitest'

const CASE_A = 'src/a.test.ts::a > one'
const CASE_B = 'src/b.test.ts::b > two'
const DECLARATION = {
	tdd: 'exempt: a rename',
	accept: [
		{ case: CASE_A, reason: 'a reason' },
		{ case: CASE_B, reason: 'another reason' },
	],
	revised: [
		{ case: 'src/a.test.ts', reason: 'a reason' },
		{ case: 'scripts/**/*.test.ts', reason: 'another reason' },
	],
	gone: [
		{ file: 'src/a.test.ts', reason: 'a reason' },
		{ file: 'src/b.test.ts', reason: 'another reason' },
	],
}

/** The text `lot` writes: tab-indented JSON, a final newline. */
function lotText(value: unknown): string {
	return `${JSON.stringify(value, null, '\t')}\n`
}

/** A package folder whose lot declaration is `declaration`. */
function declaredPackage(declaration: unknown): string {
	return initializeRepository({
		root: temporaryFolder('dialecte-lot-remove-'),
		files: { 'package.json': '{}\n', '.dialecte/lot.json': lotText(declaration) },
	})
}

function declarationOf(root: string): unknown {
	return JSON.parse(readFileSync(join(root, '.dialecte', 'lot.json'), 'utf8'))
}

describe('dialecte lot <list> --remove', () => {
	it.each([
		{ verb: 'accept', entry: CASE_A, kept: { accept: [DECLARATION.accept[1]] } },
		{ verb: 'gone', entry: 'src/b.test.ts', kept: { gone: [DECLARATION.gone[0]] } },
	])(
		'$verb --remove $entry → that entry dropped, the rest of the declaration kept',
		async ({ verb, entry, kept }) => {
			const root = declaredPackage(DECLARATION)

			const result = await lotCommand({ cwd: root, argv: [verb, '--remove', entry] })

			expect(result.exitCode).toBe(0)
			expect(result.output).toContain(`removed ${verb} ${entry}`)
			expect(declarationOf(root)).toEqual({ ...DECLARATION, ...kept })
		},
	)

	// lot revised --remove follows lot revised's rule, a lot worktree only (its station case is in
	// lot-revised-station)
	it('revised --remove src/a.test.ts in a package outside any lot → refused (exit 2): run it in a lot worktree; the declaration untouched', async () => {
		const root = declaredPackage(DECLARATION)

		const result = await lotCommand({ cwd: root, argv: ['revised', '--remove', 'src/a.test.ts'] })

		expect(result).toEqual({
			exitCode: 2,
			output: expect.stringContaining(
				"lot revised changes a lot's tests: run it in a lot worktree",
			),
		})
		expect(declarationOf(root)).toEqual(DECLARATION)
	})

	it('the last entry of a list removed → the list leaves the declaration', () => {
		const root = declaredPackage({ tdd: 'exempt: a rename', gone: [DECLARATION.gone[0]] })

		runLot({ cwd: root, argv: ['gone', '--remove', 'src/a.test.ts'] })

		expect(declarationOf(root)).toEqual({ tdd: 'exempt: a rename' })
	})

	it('an entry written twice by hand → --remove drops both copies', async () => {
		const root = declaredPackage({ accept: [DECLARATION.accept[0], DECLARATION.accept[0]] })

		await lotCommand({ cwd: root, argv: ['accept', '--remove', CASE_A] })

		expect(declarationOf(root)).toEqual({})
	})

	it('--remove of an entry its list does not hold → refused naming the closest entries, nothing written', async () => {
		const root = declaredPackage(DECLARATION)

		const result = await lotCommand({
			cwd: root,
			argv: ['accept', '--remove', 'src/a.test.ts::a > on'],
		})

		expect(result).toEqual({
			exitCode: 1,
			output: `lot: accept holds no "src/a.test.ts::a > on" (closest: "${CASE_A}", "${CASE_B}"); nothing written`,
		})
		expect(declarationOf(root)).toEqual(DECLARATION)
	})

	it.each([
		{ label: 'a reason after the entry', argv: ['accept', '--remove', CASE_A, 'a reason'] },
		{ label: 'no entry', argv: ['revised', '--remove'] },
	])('--remove with $label → usage, exit 2, nothing written', async ({ argv }) => {
		const root = declaredPackage(DECLARATION)
		const result = await lotCommand({ cwd: root, argv })

		expect(result).toEqual({ exitCode: 2, output: renderLotUsage() })
		expect(declarationOf(root)).toEqual(DECLARATION)
	})
})
