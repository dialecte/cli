import { rmSync } from 'node:fs'
import { resolve } from 'node:path'

import { git } from './scratch-repository.ts'

/**
 * Removes the loose object of the file `path` as `commit` holds it from the repository at `root`: the commit and its
 * tree still list the file, `git diff` over an unchanged index still exits 0, and `git show <commit>:./<path>` exits
 * 128. The scratch repositories write loose objects; the file's content must be its own (no other file shares it).
 */
export function deleteBlobObject(params: { root: string; commit: string; path: string }): void {
	const blob = git({
		root: params.root,
		args: ['rev-parse', `${params.commit}:${params.path}`],
	}).trim()
	const object = git({
		root: params.root,
		args: ['rev-parse', '--git-path', `objects/${blob.slice(0, 2)}/${blob.slice(2)}`],
	}).trim()
	rmSync(resolve(params.root, object))
}
