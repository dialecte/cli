/**
 * The commit-first precondition: the reader of a worktree's uncommitted paths (git's own reading, a folder that is no
 * checkout unreadable) and the one line, or reason, each lot verb prints for it.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import {
	commitFirstLineFor,
	commitFirstReasonFor,
	unreadableLineFor,
	unreadableReasonFor,
} from '../../../test/commit-first.ts'
import { createSharedScratchRepository, git, writeFiles } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { commitFirstReasonOf, commitFirstRefusal, uncommittedPathsOf } from './uncommitted.ts'

import { describe, expect, it } from 'vitest'

import type { CommitFirstVerb } from './uncommitted.types.ts'

const LOT = '0001-repo-x'

const cleanRepository = createSharedScratchRepository()
const dirtyBase = createSharedScratchRepository({ 'a.ts': 'export const a = 1\n' })
const dirtied = new Set<string>()

/** A repository holding `a.ts`, with an untracked `b.ts` and `z/new.ts`, and `a.ts` renamed to `c.ts` in the index; shared, made dirty once. */
function dirtyRepository(): string {
	const root = dirtyBase()
	if (!dirtied.has(root)) {
		writeFiles({ root, files: { 'b.ts': 'export {}\n', 'z/new.ts': 'export {}\n' } })
		git({ root, args: ['mv', 'a.ts', 'c.ts'] })
		dirtied.add(root)
	}
	return root
}

/** A folder inside a repository that holds no `.git` entry: git would read the repository above it. */
function folderWithoutCheckout(): string {
	const folder = join(cleanRepository(), 'not-a-checkout')
	mkdirSync(folder, { recursive: true })
	return folder
}

const SORTED_PATHS = ['a.ts', 'b.ts', 'c.ts', 'z/new.ts']

const VERBS: { label: string; verb: CommitFirstVerb; print?: boolean }[] = [
	{ label: 'land', verb: 'land' },
	{ label: 'describe', verb: 'describe' },
	{ label: 'describe --print', verb: 'describe', print: true },
	{ label: 'approve', verb: 'approve' },
]

describe('uncommittedPathsOf', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('a folder with no .git inside a repository -> undefined, never the repository above it', () => {
		expect(uncommittedPathsOf({ worktree: folderWithoutCheckout() })).toBeUndefined()
	})

	it('untracked files and a staged rename -> every path sorted, the rename as its two paths, each untracked file on its own', () => {
		expect(uncommittedPathsOf({ worktree: dirtyRepository() })).toEqual(SORTED_PATHS)
	})
})

describe('commitFirstRefusal', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(VERBS)(
		'$label, paths uncommitted -> the verb line with its re-run and its outcome, every path named',
		({ verb, print }) => {
			const line = commitFirstRefusal({ verb, lot: LOT, worktree: dirtyRepository(), print })

			expect(line).toBe(commitFirstLineFor({ verb, lot: LOT, paths: SORTED_PATHS, print }))
			for (const path of SORTED_PATHS) expect(line).toContain(path)
		},
	)

	it.each(VERBS)(
		'$label, git cannot read the worktree -> the unreadable line',
		({ verb, print }) => {
			expect(commitFirstRefusal({ verb, lot: LOT, worktree: folderWithoutCheckout(), print })).toBe(
				unreadableLineFor({ verb, lot: LOT, print }),
			)
		},
	)

	it.each(VERBS)('$label, nothing uncommitted -> undefined', ({ verb, print }) => {
		expect(
			commitFirstRefusal({ verb, lot: LOT, worktree: cleanRepository(), print }),
		).toBeUndefined()
	})
})

describe('commitFirstReasonOf', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('paths uncommitted -> the reason fragment, no verb prefix and no tail', () => {
		expect(commitFirstReasonOf({ lot: LOT, worktree: dirtyRepository() })).toBe(
			commitFirstReasonFor({ lot: LOT, paths: SORTED_PATHS }),
		)
	})

	it('git cannot read the worktree -> the unreadable fragment', () => {
		expect(commitFirstReasonOf({ lot: LOT, worktree: folderWithoutCheckout() })).toBe(
			unreadableReasonFor({ lot: LOT }),
		)
	})

	it('nothing uncommitted -> undefined', () => {
		expect(commitFirstReasonOf({ lot: LOT, worktree: cleanRepository() })).toBeUndefined()
	})
})
