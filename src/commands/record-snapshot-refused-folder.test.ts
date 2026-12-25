/**
 * A refused `lot snapshot` leaves the hand-over folder as it found it: a folder the call would have made is not there
 * afterwards, a folder that existed keeps its file.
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

import { describe, expect, it } from 'vitest'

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
	},
)
