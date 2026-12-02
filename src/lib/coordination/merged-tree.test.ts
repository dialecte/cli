/** The one merge-tree reader: the merged tree, the conflicted paths and their kinds, or why git gave none. */
import { spawnSync } from 'node:child_process'

import {
	createScratchRepository,
	git,
	isolateGitConfig,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { mergeConflictsOf, mergeTreeResultOf } from './merge-forecast.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

const LIMIT_MS = 30_000

const BASE_FILES = {
	'src/a.txt': 'one\ntwo\nthree\n',
	'src/b.txt': 'alpha\nbeta\n',
}
const A_OURS = { 'src/a.txt': 'one\nours\nthree\n' }
const A_THEIRS = { 'src/a.txt': 'one\ntheirs\nthree\n' }
const B_THEIRS = { 'src/b.txt': 'alpha\nbeta\ngamma\n' }

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A repository whose `ours` and `theirs` branches each commit their files on top of the base commit. */
function twoSidesOf(params: { ours: Record<string, string>; theirs: Record<string, string> }): {
	root: string
	ours: string
	theirs: string
} {
	isolateGitConfig()
	const root = createScratchRepository(BASE_FILES)
	for (const side of ['theirs', 'ours'] as const) {
		git({ root, args: ['switch', '-q', '-c', side, 'main'] })
		writeFiles({ root, files: params[side] })
		git({ root, args: ['add', '-A'] })
		git({ root, args: ['commit', '-q', '-m', `work: ${side}`] })
	}
	return {
		root,
		ours: git({ root, args: ['rev-parse', 'ours'] }).trim(),
		theirs: git({ root, args: ['rev-parse', 'theirs'] }).trim(),
	}
}

/** The same repository plus a commit that shares no history with the others. */
function unrelatedSidesOf(): { root: string; ours: string; theirs: string } {
	const sides = twoSidesOf({ ours: A_OURS, theirs: B_THEIRS })
	const emptyTree = git({
		root: sides.root,
		args: ['hash-object', '-t', 'tree', '/dev/null'],
	}).trim()
	const theirs = git({
		root: sides.root,
		args: ['commit-tree', emptyTree, '-m', 'work: unrelated'],
	}).trim()
	return { ...sides, theirs }
}

/** The tree git writes for a merge that conflicts (merge-tree exits 1 with the tree on its first line). */
function conflictedTreeOf(params: { root: string; ours: string; theirs: string }): string {
	const result = spawnSync('git', ['merge-tree', '--write-tree', params.ours, params.theirs], {
		cwd: params.root,
		encoding: 'utf8',
	})
	return result.stdout.split('\n')[0] ?? ''
}

describe('mergeTreeResultOf', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('two commits that merge clean -> the merged tree holding both sides, no conflicted path', () => {
		const { root, ours, theirs } = twoSidesOf({ ours: A_OURS, theirs: B_THEIRS })
		const tree = git({ root, args: ['merge-tree', '--write-tree', ours, theirs] }).trim()

		expect(mergeTreeResultOf({ root, ours, theirs, limitMs: LIMIT_MS })).toEqual({
			tree,
			paths: [],
			kinds: new Map(),
		})
		expect(git({ root, args: ['cat-file', '-t', tree] }).trim()).toBe('tree')
		expect(git({ root, args: ['show', `${tree}:src/a.txt`] })).toBe('one\nours\nthree\n')
		expect(git({ root, args: ['show', `${tree}:src/b.txt`] })).toBe('alpha\nbeta\ngamma\n')
	})

	it('a content conflict in a sub-folder -> the tree, the path from the repository root, its kind content', () => {
		const { root, ours, theirs } = twoSidesOf({ ours: A_OURS, theirs: A_THEIRS })
		const tree = conflictedTreeOf({ root, ours, theirs })

		expect(mergeTreeResultOf({ root, ours, theirs, limitMs: LIMIT_MS })).toEqual({
			tree,
			paths: ['src/a.txt'],
			kinds: new Map([['src/a.txt', 'content']]),
		})
		expect(git({ root, args: ['show', `${tree}:src/a.txt`] })).toMatch(/^<<<<<<< /m)
	})

	it('a modify/delete conflict -> its path with the kind modify/delete', () => {
		const { root, ours } = twoSidesOf({ ours: A_OURS, theirs: B_THEIRS })
		git({ root, args: ['switch', '-q', 'theirs'] })
		git({ root, args: ['rm', '-q', 'src/a.txt'] })
		git({ root, args: ['commit', '-q', '-m', 'work: delete'] })
		const deleted = git({ root, args: ['rev-parse', 'theirs'] }).trim()

		expect(mergeTreeResultOf({ root, ours, theirs: deleted, limitMs: LIMIT_MS })).toEqual({
			tree: expect.stringMatching(/^[0-9a-f]{40,64}$/),
			paths: ['src/a.txt'],
			kinds: new Map([['src/a.txt', 'modify/delete']]),
		})
	})

	it("unrelated histories -> failed with git's first line", () => {
		const { root, ours, theirs } = unrelatedSidesOf()

		expect(mergeTreeResultOf({ root, ours, theirs, limitMs: LIMIT_MS })).toEqual({
			failed: 'fatal: refusing to merge unrelated histories',
		})
	})
})

describe('mergeConflictsOf after the extraction', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('unrelated histories -> the merge-tree failed reason with the first line of git', () => {
		const { root, ours, theirs } = unrelatedSidesOf()

		expect(mergeConflictsOf({ root, ours, theirs, lot: 'demo', limitMs: LIMIT_MS })).toEqual({
			reason: 'merge-tree failed: fatal: refusing to merge unrelated histories',
		})
	})

	it('a content conflict -> the conflict with its line ranges between the markers', () => {
		const { root, ours, theirs } = twoSidesOf({ ours: A_OURS, theirs: A_THEIRS })

		expect(mergeConflictsOf({ root, ours, theirs, lot: 'demo', limitMs: LIMIT_MS })).toEqual({
			conflicts: [{ path: 'src/a.txt', kind: 'content', lines: [[2, 6]] }],
		})
	})
})
