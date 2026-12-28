/**
 * A refused `lot snapshot` leaves the hand-over folder as it found it: a folder the call would have made is not there
 * afterwards, a folder that existed keeps its file. A made folder filled or removed before its removal does not replace
 * the refusal; any other removal error is not hidden.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	createScratchRepository,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { runRecord } from './record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

/** What `rmdirSync` does in place of the real call; unset, the real call runs. */
const removal = vi.hoisted(() => ({
	instead: undefined as ((params: { path: string; remove: () => void }) => void) | undefined,
}))

vi.mock('node:fs', async (importOriginal) => {
	const original = await importOriginal<typeof import('node:fs')>()
	return {
		...original,
		rmdirSync(path: string) {
			function remove(): void {
				original.rmdirSync(path)
			}
			if (removal.instead === undefined) return remove()
			removal.instead({ path, remove })
		},
	}
})

afterEach(() => {
	removal.instead = undefined
})

/** A worktree with a change and an untracked nested repository: a snapshot of it is refused. */
function refusedWorktree(): string {
	const root = realpathSync(createScratchRepository({ 'a.ts': 'a\n' }))
	writeFiles({ root, files: { 'a.ts': 'a2\n' } })
	initializeRepository({ root: join(root, 'nested'), files: { 'inner.ts': 'inner\n' } })
	return root
}

/** The refusal of `lot snapshot` in the worktree `root`. */
function refusalIn(root: string): { exitCode: number; output: string } {
	return {
		exitCode: 1,
		output: `lot snapshot: nested/ in ${root}: a nested repository or a submodule is no file of the lot`,
	}
}

describe(
	'a refused lot snapshot leaves the hand-over folder as it was',
	{ timeout: 60_000 },
	() => {
		it('a hand-over folder of no lot that does not exist yet, refused (nested repository) → the refusal, and the folder does not exist', () => {
			const root = refusedWorktree()
			const folder = join(realpathSync(temporaryFolder('dialecte-handover-')), 'handover')

			const result = runRecord({ cwd: root, argv: ['snapshot', folder, '--round', '1'] })

			expect(result).toEqual(refusalIn(root))
			expect(existsSync(folder)).toBe(false)
		})

		it('a hand-over folder of no lot that exists and holds a file, refused (nested repository) → the refusal, the folder and its file unchanged', () => {
			const root = refusedWorktree()
			const folder = realpathSync(temporaryFolder('dialecte-handover-'))
			writeFileSync(join(folder, 'notes.md'), 'kept\n')

			const result = runRecord({ cwd: root, argv: ['snapshot', folder, '--round', '1'] })

			expect(result).toEqual(refusalIn(root))
			expect(readdirSync(folder)).toEqual(['notes.md'])
			expect(readFileSync(join(folder, 'notes.md'), 'utf8')).toBe('kept\n')
		})

		it.each([
			{
				title:
					'the made folder gains a file just before its removal → the refusal, the folder and the file stay',
				instead: ({ path, remove }: { path: string; remove: () => void }) => {
					writeFileSync(join(path, 'late.md'), 'late\n')
					remove()
				},
				expected: refusalIn,
				entries: ['late.md'],
			},
			{
				title:
					'the made folder is removed just before its removal → the refusal, and the folder does not exist',
				instead: ({ remove }: { path: string; remove: () => void }) => {
					remove()
					remove()
				},
				expected: refusalIn,
				entries: undefined,
			},
			{
				title: 'the removal of the made folder fails with EACCES → that error, not the refusal',
				instead: () => {
					throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
				},
				expected: () => ({ exitCode: 1, output: 'lot snapshot: EACCES' }),
				entries: [],
			},
		])('$title', ({ instead, expected, entries }) => {
			const root = refusedWorktree()
			const folder = join(realpathSync(temporaryFolder('dialecte-handover-')), 'handover')
			removal.instead = instead

			const result = runRecord({ cwd: root, argv: ['snapshot', folder, '--round', '1'] })

			expect(result).toEqual(expected(root))
			expect(existsSync(folder) ? readdirSync(folder) : undefined).toEqual(entries)
		})
	},
)
