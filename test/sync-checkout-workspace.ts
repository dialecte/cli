/** A repository with a linked worktree for the sync-checkout cases, and reads of its shared exclude file. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createScratchRepository, git, temporaryFolder, writeFiles } from './scratch-repository.ts'
import { APP_FILES, INSTALLED_FILES } from './sync-checkout-workspace.constants.ts'

/** A main checkout and a linked worktree of it, both with the dependency installed. */
export function checkouts(files: Readonly<Record<string, string>> = {}): {
	main: string
	worktree: string
} {
	const main = createScratchRepository({ ...APP_FILES, ...files })
	const worktree = join(temporaryFolder('dialecte-linked-'), 'lot')
	git({ root: main, args: ['worktree', 'add', '-q', '-b', 'feat/lot', worktree] })
	writeFiles({ root: main, files: { ...INSTALLED_FILES } })
	writeFiles({ root: worktree, files: { ...INSTALLED_FILES } })
	return { main, worktree }
}

/** The shared exclude file of the repository of `main`. */
export function excludeOf(main: string): string {
	return readFileSync(join(main, '.git', 'info', 'exclude'), 'utf8')
}

/** The lines `after` holds that `before` does not, sorted. */
export function addedLines(params: { before: string; after: string }): string[] {
	const known = params.before.split('\n')
	return params.after
		.split('\n')
		.filter((line) => line !== '' && !known.includes(line))
		.sort()
}
