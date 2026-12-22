/**
 * The state hash of a worktree: sha256 of the tree it would commit - HEAD's tree with the changed and
 * untracked files on top as `git add -A` stages them (deletions removed), `.dialecte/` left out. The tree is
 * built in an index of its own (no commit object made): the repository's index is never touched.
 */
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import path from 'node:path'

import { readGit } from '../git.ts'
import { addWorkingFilesToTree } from '../handover/trial-base.ts'
import { workTreeTopOf } from '../review-rounds/worktree-state.ts'
import { STATE_EXCLUDED_PATTERN } from './gate-records.constants.ts'

import type { WorkingState } from './gate-records.types.ts'
import type { PlatformPath } from 'node:path'

/** The state hash of the worktree `root` is in (any folder of it). */
export function computeStateHash(root: string): string {
	return hashStateTree(computeStateTree(root))
}

/** The tree the worktree `root` is in would commit: the git tree id its state hash is the sha256 of. */
export function computeStateTree(root: string): string {
	return computeWorkingState(root).tree
}

/** The working state of the worktree `root` is in (any folder of it): its tree, and its nested repositories. */
export function computeWorkingState(root: string): WorkingState {
	const top = workTreeTopOf(root) ?? root
	const { files, nested } = readWorkingPaths(top)
	const headTree = readGit({ root: top, args: ['rev-parse', 'HEAD^{tree}'] }).trim()
	const tree = addWorkingFilesToTree({
		root: top,
		tree: headTree,
		files: files.filter((file) => !STATE_EXCLUDED_PATTERN.test(file)),
	})
	return { tree, nested: packageRelative({ top, root, paths: nested }) }
}

/** The `top`-relative `paths` below the folder `root`, relative to it; the others dropped. */
function packageRelative(params: {
	top: string
	root: string
	paths: readonly string[]
}): string[] {
	return packageRelativePaths({
		prefix: path.relative(realpathSync.native(params.top), realpathSync.native(params.root)),
		paths: params.paths,
		flavour: path,
	})
}

/**
 * The git-style (`/`-separated) `paths` below the package folder `prefix` (written in the `flavour`'s own separator,
 * as `flavour.relative` gives it), relative to it; the others dropped. An empty `prefix` keeps every path.
 */
export function packageRelativePaths(params: {
	prefix: string
	paths: readonly string[]
	flavour: PlatformPath
}): string[] {
	const { prefix, paths, flavour } = params
	if (prefix === '') return [...paths]
	const segments = prefix.split(flavour.sep).join('/')
	return paths
		.filter((entry) => entry.startsWith(`${segments}/`))
		.map((entry) => entry.slice(segments.length + 1))
}

/** The state hash of a tree: sha256 (hex) of its id. */
export function hashStateTree(tree: string): string {
	return createHash('sha256').update(tree).digest('hex')
}

/**
 * The paths at `top` that differ from HEAD (deleted ones included) and the untracked ones git does not
 * ignore, relative to `top`; a nested repository (listed as a folder) left out. No optional lock taken.
 */
export function listWorkingChanges(top: string): string[] {
	return readWorkingPaths(top).files
}

/** The working changes of `top` (`files`) and its untracked nested repositories (`nested`, listed as `dir/`). */
function readWorkingPaths(top: string): { files: string[]; nested: string[] } {
	const changed = readGit({
		root: top,
		args: ['--no-optional-locks', 'diff', '--name-only', '-z', '--no-renames', 'HEAD'],
	})
	const untracked = readGit({
		root: top,
		args: ['--no-optional-locks', 'ls-files', '-z', '--others', '--exclude-standard'],
	})
	const paths = new Set([...changed.split('\0'), ...untracked.split('\0')].filter(Boolean))
	const all = [...paths]
	return {
		files: all.filter((entry) => !entry.endsWith('/')),
		nested: all.filter((entry) => entry.endsWith('/')),
	}
}

/** The state hash of the committed HEAD of the worktree `root` is in: what a gate run on that tree, uncommitted work committed, holds. */
export function headStateHashOf(params: { root: string }): string {
	return hashStateTree(readGit({ root: params.root, args: ['rev-parse', 'HEAD^{tree}'] }).trim())
}
