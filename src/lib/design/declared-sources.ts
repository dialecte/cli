/**
 * The shared areas a lot is held to as its views read them, from files only, no process (DESIGN-GATE section 1, review
 * round 1): the base snapshot `lot start` records, the repository's main checkout's `package.json` and
 * the lot's worktree's, each glob once. Neither a worktree edit nor a main checkout behind the base narrows them.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { heldDeclaredHighOf } from '../risk/held-declared-high.ts'
import { readIdentity } from '../store/identity.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { BASE_DECLARED_SCHEMA } from './design.constants.ts'

/**
 * The checkouts and the base snapshot a lot is held to as its views read them, the inputs of `heldDeclaredHighOf`: the
 * repository's main checkout and the lot's worktree when it exists, and the snapshot `lot start` recorded.
 *
 * @intent read where a lot's shared areas are declared without starting a process
 * @internal
 */
export function viewSourcesOf(params: { lotFolder: string }): {
	checkouts: string[]
	snapshot: string[]
} {
	const identity = readIdentity(params)
	const snapshot = readBaseSnapshot(params)
	if (identity === undefined) return { checkouts: [], snapshot }
	const { worktree } = identity
	return {
		checkouts: [
			identity.repository,
			...(worktree !== null && existsSync(worktree) ? [worktree] : []),
		],
		snapshot,
	}
}

/**
 * The areas a view holds a lot to: its base snapshot, its main checkout's and its worktree's.
 *
 * @intent read the shared areas a lot is held to without starting a process
 * @internal
 */
export function viewDeclaredHighOf(params: { lotFolder: string }): string[] {
	return heldDeclaredHighOf(viewSourcesOf(params))
}

/**
 * The globs of the lot folder's base snapshot; none without it or when it does not read.
 *
 * @intent read the base snapshot a lot's start recorded, from the file only
 * @internal
 */
export function readBaseSnapshot(params: { lotFolder: string }): string[] {
	const file = join(params.lotFolder, STORE_FILES.baseDeclared)
	if (!existsSync(file)) return []
	try {
		const value = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
		if (value.schema !== BASE_DECLARED_SCHEMA || !Array.isArray(value.globs)) return []
		return value.globs.filter(isText)
	} catch {
		return []
	}
}

/** Whether a glob of the snapshot is a string (a file edited by hand may hold anything). */
function isText(value: unknown): value is string {
	return typeof value === 'string'
}
