import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { readEvents } from '../events/read-events.ts'
import { listWorkingChanges, computeStateTree } from '../gate-records/state-hash.ts'
import { probeGit, readGit } from '../git.ts'
import { commitOf } from '../handover/merge-lot.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { isRebasing } from '../landing/rebase-onto.ts'
import { readPackageJson } from '../package-json.ts'
import { isPackageTestCode, isProductionPath, readSyncOutputs } from '../tdd/tdd-files.ts'
import { FREE_FILE_PATTERN, STATION_KIND_LINES } from './station-kind-refusal.constants.ts'
import { STORE_FILES } from './store.constants.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { SyncOutputs } from '../tdd/tdd.types.ts'
import type { ListedFile, StationDrift } from './station-kind-refusal.types.ts'

/**
 * The drift of a worktree since the last station end: a merge or rebase in progress, or the test and production files
 * that changed outside any station; undefined when nothing is listed, or when the last end's tree is pruned. Throws when
 * a git read of the worktree fails.
 */
export function readDrift(params: {
	worktree: string
	lotFolder: string
	verb: string
	lot: string
}): StationDrift | undefined {
	const { worktree, lotFolder, verb, lot } = params
	const ends = readEvents({ file: join(lotFolder, STORE_FILES.events) }).events.filter(
		(event) => event.kind === 'station.end',
	)
	const anchor = ends[ends.length - 1]
	if (anchor === undefined || typeof anchor.stateTree !== 'string') return undefined
	const tree = anchor.stateTree
	// `cat-file -e` exits 1 for an object git does not hold: a pruned end tree leaves nothing to compare
	const held = probeGit({ root: worktree, args: ['cat-file', '-e', tree], noExit: [1] })
	if ('no' in held) return undefined
	if ('failed' in held)
		throw new Error(
			fillMessage({ template: STATION_KIND_LINES.unread, values: { verb, lot, read: held.read } }),
		)
	if (isMidMerge(worktree)) return { midMerge: true }
	const files = driftedFromEnd({ root: worktree, tree })
	if (files.length === 0) return undefined
	const packageJson = readPackageJson(worktree)
	const syncOutputs = readSyncOutputs(worktree)
	const listed = files.flatMap(function listedOf(file) {
		const kind = kindOfFile({ root: worktree, file, packageJson, syncOutputs })
		return kind === undefined ? [] : [{ kind, file }]
	})
	if (listed.length === 0) return undefined
	return { midMerge: false, run: anchor.run, at: anchor.at, tree, listed }
}

/** True while a merge (`MERGE_HEAD`) or a rebase (`rebase-merge`, `rebase-apply`) is in progress in the worktree. */
function isMidMerge(root: string): boolean {
	if (commitOf({ root, revision: 'MERGE_HEAD' }) !== undefined) return true
	return isRebasing({ worktree: root })
}

/** The uncommitted files, still on disk, that differ between the tree of the last end and the tree now; sorted. */
export function driftedFromEnd(params: { root: string; tree: string }): string[] {
	const { root, tree } = params
	const now = computeStateTree(root)
	const uncommitted = new Set(listWorkingChanges(root))
	const differing = readGit({
		root,
		args: ['diff-tree', '-r', '-z', '--name-only', '--no-renames', tree, now],
	})
		.split('\0')
		.filter(Boolean)
	return [...new Set(differing)]
		.filter((file) => uncommitted.has(file) && existsSync(join(root, file)))
		.sort()
}

/** The kind of the file: test code first, else production (never free markdown); undefined when it is of neither. */
function kindOfFile(params: {
	root: string
	file: string
	packageJson: PackageJson
	syncOutputs: SyncOutputs
}): ListedFile['kind'] | undefined {
	const { root, file, packageJson, syncOutputs } = params
	if (isPackageTestCode({ root, file, packageJson })) return 'test'
	if (isProductionPath({ root, file, packageJson, syncOutputs }) && !FREE_FILE_PATTERN.test(file))
		return 'production'
	return undefined
}
