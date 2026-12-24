import { rmSync } from 'node:fs'
import { resolve } from 'node:path'

import { changedTestCodeOf } from '../src/lib/tdd/test-code-presence.ts'
import { git } from './scratch-repository.ts'

import type { TestCodePresence } from '../src/lib/tdd/test-code-presence.types.ts'

/**
 * The presence map of the package at `root` since `base`; a scene whose map cannot be read fails the test naming the
 * read, never an empty map.
 */
export function presenceOf(params: { root: string; base: string }): TestCodePresence {
	const presence = changedTestCodeOf(params)
	if ('unread' in presence) throw new Error(presence.unread.text)
	return presence
}

/**
 * Removes the loose object of the root tree of `commit` from the repository at `root`: the commit, its ancestors and
 * every other read still answer, a diff against it exits 128. The scratch repositories write loose objects.
 */
export function deleteTreeObject(params: { root: string; commit: string }): void {
	const tree = git({ root: params.root, args: ['rev-parse', `${params.commit}^{tree}`] }).trim()
	const object = git({
		root: params.root,
		args: ['rev-parse', '--git-path', `objects/${tree.slice(0, 2)}/${tree.slice(2)}`],
	}).trim()
	rmSync(resolve(params.root, object))
}
