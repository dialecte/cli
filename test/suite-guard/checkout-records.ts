/**
 * The records of a checkout: the `dialecte-*` entries of its git folder and of its common git folder, folders walked.
 * It only reads: two runs may read the same checkout at once.
 */
import { execFileSync } from 'node:child_process'
import { lstatSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { clearRepositoryEnvironment } from '../../src/lib/git-environment.ts'
import { RECORD_PREFIX } from './checkout-records.constants.ts'

/**
 * Each record file of the checkout at `root`, by its absolute path, with its fingerprint (modification time and
 * size). Git is asked with the repository variables of `environment` cleared on a copy of it.
 */
export function recordFingerprints(params: {
	root: string
	environment: NodeJS.ProcessEnv
}): Record<string, string> {
	const records = gitFoldersOf(params).flatMap((folder) =>
		readdirSync(folder)
			.filter((name) => name.startsWith(RECORD_PREFIX))
			.flatMap((name) => fingerprintsUnder({ path: join(folder, name) })),
	)
	return Object.fromEntries(records)
}

/** The paths made, rewritten or removed between two readings, sorted. */
export function changedRecords(params: {
	before: Record<string, string>
	after: Record<string, string>
}): string[] {
	const { before, after } = params
	const paths = new Set([...Object.keys(before), ...Object.keys(after)])
	return [...paths].filter((path) => before[path] !== after[path]).sort()
}

/** The git folder of the checkout at `root` and its common one (the same folder outside a linked worktree). */
function gitFoldersOf(params: { root: string; environment: NodeJS.ProcessEnv }): string[] {
	const { root } = params
	const environment = { ...params.environment }
	clearRepositoryEnvironment(environment)
	const answer = execFileSync('git', ['rev-parse', '--git-dir', '--git-common-dir'], {
		cwd: root,
		env: environment,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
	})
	// git may answer relative to the folder it runs in
	const folders = answer
		.trim()
		.split('\n')
		.map((folder) => resolve(root, folder.trim()))
	return [...new Set(folders)]
}

/** The files at or under `path`, each with its fingerprint; none when it went since its folder was listed. */
function fingerprintsUnder(params: { path: string }): [string, string][] {
	const { path } = params
	const status = lstatSync(path, { throwIfNoEntry: false })
	if (status === undefined) return []
	if (!status.isDirectory()) return [[path, `${status.mtimeMs}:${status.size}`]]
	return readdirSync(path).flatMap((name) => fingerprintsUnder({ path: join(path, name) }))
}
