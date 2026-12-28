import { statSync } from 'node:fs'
import { isAbsolute, join, relative, sep } from 'node:path'

import { realPathOf } from '../file-system.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { readGit } from '../git.ts'
import { treeDiffOf } from '../store/station-issues.ts'
import { readPackageDeclaration } from './package-declaration.ts'
import { isPackageTestCode } from './tdd-files.ts'

import type { PackageDeclaration } from './package-declaration.types.ts'

/**
 * True when the failed step names one file or more and each is the test-writer's own: it differs from the end's tree,
 * and is test code or was not in that tree.
 *
 * @intent tell whether a failing step names only files a test-writer may repair
 * @internal
 */
export function namesOwnFilesOnly(params: {
	/** The package root. */
	root: string
	/** The tree the implementer's or fixer's end recorded; `undefined` when it recorded none. */
	endTree: string | undefined
	/** The last lines of the failed step's output. */
	tail: string
	/** True for the rules step: only its lines of severity `error` count. */
	rules: boolean
}): boolean {
	const { root, endTree, tail, rules } = params
	if (endTree === undefined) return false
	// of the rules, only a line of severity `error`: its path, then the severity
	const lines = tail.split('\n').filter((line) => !rules || /^\S+\s+error\s/.test(line))
	const named = lines.flatMap((line) => namedFileOf({ root, line }) ?? [])
	if (named.length === 0) return false
	const read = readPackageDeclaration({ root })
	// a red refuses an unread declaration before any step: here it means no more than none declared
	const declaration =
		'unread' in read ? { productionFolders: [], generatedDocs: [] } : read.declaration
	const own = ownFilesOf({ root, endTree, declaration })
	return own !== undefined && named.every((file) => own.has(file))
}

/** The package-relative file the line opens with, when the worktree holds it. */
function namedFileOf(params: { root: string; line: string }): string | undefined {
	// the path a tool's line opens with: alone, or after the corner of an oxlint frame
	const path = /^(?:\s*[,╭][-─]\[)?([^\s:()[\]]+)/.exec(params.line)?.[1]
	if (path === undefined) return undefined
	const file = isAbsolute(path) ? relative(realPathOf(params.root), path) : join(path)
	const held = statSync(join(params.root, file), { throwIfNoEntry: false })
	return held?.isFile() ? file.split(sep).join('/') : undefined
}

/**
 * The files a test-writer may repair: those that differ from the end's tree and are test code, or were not in that
 * tree; `undefined` when the tree is gone from git.
 */
function ownFilesOf(params: {
	root: string
	endTree: string
	declaration: PackageDeclaration
}): Set<string> | undefined {
	const { root, endTree, declaration } = params
	try {
		const listing = ['ls-tree', '-r', '-z', '--name-only', endTree]
		const held = new Set(readGit({ root, args: listing }).split('\0'))
		const changed = treeDiffOf({ root, fromTree: endTree, toTree: computeStateTree(root) })
		return new Set(
			changed.filter((file) => !held.has(file) || isPackageTestCode({ root, file, declaration })),
		)
	} catch {
		return undefined
	}
}
