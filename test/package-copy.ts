/**
 * A copy of this package as a repository of its own, for the cases that run a command which writes a record into the
 * git folder of the package it reads: the record lands in the copy's git folder, never in the checkout's.
 *
 * It holds the working `src/`, `package.json`, `tsconfig.json` and `.github/pull_request_template.md` in one commit,
 * with `node_modules` linked and listed in `.git/info/exclude`. The files are hard links to the package's own (copied
 * only when linking across devices fails): a hard link shares the bytes with its source, so the copy's files are read,
 * never written. `README.md`, which `initializeRepository` writes, is never in the linked list.
 *
 * A caller that reads more of the package names it in `extraPaths`, linked and committed with the rest: the rules
 * check over the knowledge code names the `test/synthetic-standard` files and `test/index-synthetic-standard.ts`.
 */
import { appendFileSync, cpSync, linkSync, mkdirSync, readdirSync, symlinkSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

import { initializeRepository } from './scratch-repository.ts'
import { PACKAGE_ROOT } from './step4-cases.constants.ts'

/** The paths of the package's `folder`'s files, relative to the package root. */
function filesUnder(folder: string): string[] {
	return readdirSync(join(PACKAGE_ROOT, folder), { recursive: true, withFileTypes: true })
		.filter((entry) => !entry.isDirectory())
		.map((entry) => relative(PACKAGE_ROOT, join(entry.parentPath, entry.name)))
}

/** Gives the copy at `root` the package's file at `path`: a hard link, else a copy. */
function linkFile(params: { root: string; path: string }): void {
	const source = join(PACKAGE_ROOT, params.path)
	const target = join(params.root, params.path)
	mkdirSync(dirname(target), { recursive: true })
	try {
		linkSync(source, target)
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error
		cpSync(source, target)
	}
}

/** Makes the copy in `root` (a folder of the test's own, removed by the test) and returns it. */
export function createPackageCopy(params: { root: string; extraPaths?: string[] }): string {
	const { root, extraPaths = [] } = params
	const paths = [
		...filesUnder('src'),
		'package.json',
		'tsconfig.json',
		join('.github', 'pull_request_template.md'),
		...extraPaths,
	]
	for (const path of paths) linkFile({ root, path })
	initializeRepository({ root })
	// linked after the commit, so it is never in it; a junction needs no privilege on Windows
	symlinkSync(join(PACKAGE_ROOT, 'node_modules'), join(root, 'node_modules'), 'junction')
	appendFileSync(join(root, '.git', 'info', 'exclude'), 'node_modules\n')
	return root
}
