import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { LOT_FILE } from '../worktree/worktree.constants.ts'
import { RETIREMENTS_FILE } from './retirements.constants.ts'
import { STORE_FILES } from './store.constants.ts'

/**
 * The mark of what a lot declares and records beside its tree: the lot file and the store's accept, revision and
 * retirement lines, by content. `undefined` when one cannot be read (a missing file is no error).
 */
export function declaredMarkOf(params: {
	worktree: string
	lotFolder: string
}): string | undefined {
	const { worktree, lotFolder } = params
	const files = [
		join(worktree, LOT_FILE),
		join(lotFolder, STORE_FILES.accepts),
		join(lotFolder, STORE_FILES.revisions),
		join(lotFolder, RETIREMENTS_FILE),
	]
	try {
		return createHash('sha256')
			.update(JSON.stringify(files.map(contentOf)))
			.digest('hex')
	} catch {
		return undefined
	}
}

/** A file's bytes as base64; null when there is none. Throws on any other read error. */
function contentOf(path: string): string | null {
	try {
		return readFileSync(path).toString('base64')
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
		throw error
	}
}
