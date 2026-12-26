import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { readEvents } from '../events/read-events.ts'
import { listWorkingChanges, computeStateTree } from '../gate-records/state-hash.ts'
import { FULL_OBJECT_ID_PATTERN } from '../gate/gate-base.constants.ts'
import { probeGit, readGit } from '../git.ts'
import { commitOf } from '../handover/merge-lot.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { isRebasing } from '../landing/rebase-onto.ts'
import { readPackageJson } from '../package-json.ts'
import { isPackageTestCode, isProductionPath, readSyncOutputs } from '../tdd/tdd-files.ts'
import { FREE_FILE_PATTERN, STATION_KIND_LINES } from './station-kind-refusal.constants.ts'
import { STORE_FILES } from './store.constants.ts'

import type { LotEvent } from '../events/event.types.ts'
import type { GeneratedTrees } from '../gate/gate-config.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { SyncOutputs } from '../tdd/tdd.types.ts'
import type { ListedFile, StationDrift } from './station-kind-refusal.types.ts'

/**
 * The drift of a worktree since the last station end: a merge or rebase in progress, or the test and production files
 * that changed outside any station (`driftedOutsideGenerators`); undefined when nothing is listed, or when the last
 * end's tree is pruned. Throws when a git read of the worktree fails.
 */
export function readDrift(params: {
	worktree: string
	lotFolder: string
	verb: string
	lot: string
}): StationDrift | undefined {
	const { worktree, lotFolder, verb, lot } = params
	const { events } = readEvents({ file: join(lotFolder, STORE_FILES.events) })
	const anchor = events.filter((event) => event.kind === 'station.end').at(-1)
	if (anchor === undefined || typeof anchor.stateTree !== 'string') return undefined
	const tree = anchor.stateTree
	// a pruned end tree leaves nothing to compare
	const held = holdsTree({
		root: worktree,
		tree,
		failureOf: (read) =>
			fillMessage({ template: STATION_KIND_LINES.unread, values: { verb, lot, read } }),
	})
	if (!held) return undefined
	if (isMidMerge(worktree)) return { midMerge: true }
	const later = events.slice(events.lastIndexOf(anchor) + 1)
	const files = driftedOutsideGenerators({ root: worktree, tree, events: later })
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
	return driftedBetween({ root, tree, now: computeStateTree(root) })
}

/**
 * `driftedFromEnd` less the files holding a content an unbroken chain of generator runs made: the accepted contents of
 * a file are its content in `tree`, absent being one too, then, for each later run whose tree before holds an accepted
 * content, its content in the tree after. A content is the file's mode and blob; a run with a tree git no longer holds
 * adds nothing, nor does a run of a review throwaway. `events` are those recorded after the end that recorded `tree`.
 */
export function driftedOutsideGenerators(params: {
	root: string
	tree: string
	events: readonly LotEvent[]
}): string[] {
	const { root, tree, events } = params
	const now = computeStateTree(root)
	const files = driftedBetween({ root, tree, now })
	if (files.length === 0) return files
	const runs = events
		.flatMap(generatedTreesOf)
		.filter((run) => holdsTree({ root, tree: run.before }) && holdsTree({ root, tree: run.after }))
	if (runs.length === 0) return files
	function contentsIn(at: string): ReadonlyMap<string, string> {
		return readContents({ root, tree: at, files })
	}
	const atEnd = contentsIn(tree)
	const accepted = new Map(files.map((file) => [file, new Set([atEnd.get(file)])]))
	for (const run of runs) {
		const before = contentsIn(run.before)
		const after = contentsIn(run.after)
		for (const [file, contents] of accepted)
			if (contents.has(before.get(file))) contents.add(after.get(file))
	}
	const current = contentsIn(now)
	return files.filter((file) => !accepted.get(file)?.has(current.get(file)))
}

/**
 * The trees of the generator run a step end recorded; none for any other event, a review throwaway's run (its files
 * are not the worktree's), or a value that is no tree id.
 */
function generatedTreesOf(event: LotEvent): GeneratedTrees[] {
	if (event.kind !== 'step.end' || event.throwaway === true) return []
	const { before, after } = (event.generated ?? {}) as Partial<GeneratedTrees>
	if (typeof before !== 'string' || typeof after !== 'string') return []
	const ids = [before, after]
	return ids.every((id) => FULL_OBJECT_ID_PATTERN.test(id)) ? [{ before, after }] : []
}

/** Whether git holds the tree; throws when the read fails, with `failureOf` of the failed read when given. */
// dialecte-allow duplicate-read: asks git for a tree object, not for the work tree holding a folder
function holdsTree(params: {
	root: string
	tree: string
	failureOf?: (read: string) => string
}): boolean {
	// `cat-file -e` exits 1 for an object git does not hold
	const held = probeGit({ root: params.root, args: ['cat-file', '-e', params.tree], noExit: [1] })
	if ('failed' in held) throw new Error(params.failureOf?.(held.read) ?? held.read)
	return 'yes' in held
}

/** The mode and object id of each of `files` the tree holds, by path; an absent file has no entry. */
function readContents(params: {
	root: string
	tree: string
	files: readonly string[]
}): ReadonlyMap<string, string> {
	const { root, tree, files } = params
	const output = readGit({ root, args: ['ls-tree', '-r', '-z', tree, '--', ...files] })
	return new Map(
		output
			.split('\0')
			.filter(Boolean)
			// `<mode> <type> <object>\t<path>`
			.map((entry) => [entry.slice(entry.indexOf('\t') + 1), entry.slice(0, entry.indexOf('\t'))]),
	)
}

/** The uncommitted files, still on disk, that differ between the two trees; sorted. */
function driftedBetween(params: { root: string; tree: string; now: string }): string[] {
	const { root, tree, now } = params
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
