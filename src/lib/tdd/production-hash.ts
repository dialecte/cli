/** The production hash of a git tree: one `git ls-tree`, no file read. */
import { createHash } from 'node:crypto'

import { readGit } from '../git.ts'
import {
	GITLINK_OBJECT_TYPE,
	LS_TREE_ARGS,
	LS_TREE_ENTRY_PATTERN,
} from './production-hash.constants.ts'
import { FOLDER_ENTRY_REFUSAL } from './tdd.constants.ts'

/**
 * sha256 over the production entries of `tree`, listed from `root` in git's order: each path with its mode and
 * the object id git commits for it; a refusal naming the path when one is a nested repository (a gitlink).
 */
export function hashProductionTree(params: {
	/** The package folder git runs in: `ls-tree` lists the tree below it, paths relative to it. */
	root: string
	/** The tree to hash: the working state's tree, or a commit's. */
	tree: string
	/** Whether a package-relative path is production. */
	isProduction: (file: string) => boolean
}): string | { refusal: string } {
	const { root, tree, isProduction } = params
	const listing = readGit({ root, args: [...LS_TREE_ARGS, tree] })
	const hash = createHash('sha256')
	for (const line of listing.split('\0')) {
		const entry = LS_TREE_ENTRY_PATTERN.exec(line)
		if (!entry) continue
		const [, mode, type, object, path] = entry
		if (!isProduction(path)) continue
		if (type === GITLINK_OBJECT_TYPE)
			return { refusal: FOLDER_ENTRY_REFUSAL.replace('{path}', () => path) }
		hash.update(`${path}\0${mode} ${object}\n`)
	}
	return hash.digest('hex')
}
