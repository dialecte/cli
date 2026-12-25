/**
 * A folder's own `.git` read from the file system, with no git process: what read-only commands may ask of a repository
 * without reaching `node:child_process`.
 */
import { join } from 'node:path'

import { isFolder, isPresent } from './file-system.ts'
import { GIT_FOLDER_NAME } from './git-hooks.constants.ts'

/**
 * What `root`'s own `.git` is, read from the file system with no git process: a `folder` is a main checkout's, a `file`
 * a linked worktree's (or a submodule's); `none` when `root` holds no `.git` of its own.
 */
export function gitEntryKindOf(params: { root: string }): 'folder' | 'file' | 'none' {
	const entry = join(params.root, GIT_FOLDER_NAME)
	if (!isPresent(entry)) return 'none'
	return isFolder(entry) ? 'folder' : 'file'
}
