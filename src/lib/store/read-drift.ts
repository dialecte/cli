import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { listWorkingChanges, computeStateTree } from '../gate-records/state-hash.ts'
import { FULL_OBJECT_ID_PATTERN } from '../gate/gate-base.constants.ts'
import { operationInProgressOf } from '../git-operation.ts'
import { readGit } from '../git.ts'
import { readPackageJson } from '../package-json.ts'
import { readPackageDeclaration } from '../tdd/package-declaration.ts'
import { isPackageTestCode, isProductionPath, readSyncOutputs } from '../tdd/tdd-files.ts'
import { damagedReasonOf, heldTreeOf, readLastEnd } from './last-end.ts'
import { FREE_FILE_PATTERN } from './station-kind-refusal.constants.ts'

import type { LotEvent } from '../events/event.types.ts'
import type { GeneratedTrees } from '../gate/gate-config.types.ts'
import type { PackageDeclaration } from '../tdd/package-declaration.types.ts'
import type { SyncOutputs } from '../tdd/tdd.types.ts'
import type {
	ListedFile,
	StationDrift,
	UncheckedDrift,
	UnreadDrift,
} from './station-kind-refusal.types.ts'

/**
 * The drift of a worktree since the last station end: a merge, squash merge or rebase in progress, or the test and production files
 * that changed outside any station (`driftedOutsideGenerators`); `unchecked`, with why, when the end's tree is lost, or
 * when nothing is listed and a line of the events cannot be read; `unread`, with its refusal, when a file differs and the
 * declaration cannot be read; undefined when there is nothing to report. Throws when a git read of the worktree fails,
 * or when a file differs and its package.json cannot be read.
 */
export function readDrift(params: {
	worktree: string
	lotFolder: string
}): StationDrift | UncheckedDrift | UnreadDrift | undefined {
	const { worktree, lotFolder } = params
	const last = readLastEnd({ lotFolder, worktree })
	const reason = damagedReasonOf({ damaged: last.damaged })
	const damaged = reason === undefined ? undefined : { unchecked: reason }
	if (last.kind === 'none') return damaged
	if ('lost' in last.tree) return { unchecked: last.tree.lost }
	const tree = last.tree.held
	if (operationInProgressOf({ root: worktree }) !== undefined) return { midMerge: true }
	const files = driftedOutsideGenerators({ root: worktree, tree, events: last.later })
	if (files.length === 0) return damaged
	// a worktree package.json that does not read is a failed read, thrown with its own sentence
	readPackageJson(worktree)
	const read = readPackageDeclaration({ root: worktree })
	if ('unread' in read) return { unread: read.unread.text }
	const { declaration } = read
	const syncOutputs = readSyncOutputs(worktree)
	const listed = files.flatMap(function listedOf(file) {
		const kind = kindOfFile({ root: worktree, file, declaration, syncOutputs })
		return kind === undefined ? [] : [{ kind, file }]
	})
	if (listed.length === 0) return damaged
	return { midMerge: false, run: last.end.run, at: last.end.at, tree, listed }
}

/**
 * True while a merge or a rebase is in progress in the worktree; a squash merge is not one here, as git keeps its
 * message after the squash is undone, until the next commit.
 */
export function isMidMerge(root: string): boolean {
	const operation = operationInProgressOf({ root })
	return operation === 'merge' || operation === 'rebase'
}

/** The uncommitted files, still on disk, that differ between the tree of the last end and the tree now; sorted. */
export function driftedFromEnd(params: { root: string; tree: string }): string[] {
	const { root, tree } = params
	return driftedBetween({ root, tree, now: computeStateTree(root) })
}

/** `driftedFromEnd` less what generator runs made (`outsideGenerators`); `events` are those recorded after the end. */
export function driftedOutsideGenerators(params: {
	root: string
	tree: string
	events: readonly LotEvent[]
}): string[] {
	const { root, tree, events } = params
	const now = computeStateTree(root)
	const files = driftedBetween({ root, tree, now })
	return outsideGenerators({ root, fromTree: tree, toTree: now, files, events })
}

/**
 * The `files` whose content in `toTree` no unbroken chain of generator runs made: the accepted contents of a file are
 * its content in `fromTree`, absent being one too, then, for each later run whose tree before holds an accepted
 * content, its content in the tree after. A content is the file's mode and blob; a run with a tree git no longer holds
 * adds nothing, nor does a run of a review throwaway. `events` are those recorded after `fromTree` was taken.
 */
export function outsideGenerators(params: {
	root: string
	fromTree: string
	toTree: string
	files: string[]
	events: readonly LotEvent[]
}): string[] {
	const { root, fromTree, toTree, files, events } = params
	if (files.length === 0) return files
	const runs = events
		.flatMap(generatedTreesOf)
		.filter((run) =>
			[run.before, run.after].every((id) => 'held' in heldTreeOf({ root, tree: id })),
		)
	if (runs.length === 0) return files
	function contentsIn(at: string): ReadonlyMap<string, string> {
		return readContents({ root, tree: at, files })
	}
	const atStart = contentsIn(fromTree)
	const accepted = new Map(files.map((file) => [file, new Set([atStart.get(file)])]))
	for (const run of runs) {
		const before = contentsIn(run.before)
		const after = contentsIn(run.after)
		for (const [file, contents] of accepted)
			if (contents.has(before.get(file))) contents.add(after.get(file))
	}
	const current = contentsIn(toTree)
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

/** The mode and object id of each of `files` the tree holds, by path; an absent file has no entry. */
export function readContents(params: {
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
export function kindOfFile(params: {
	root: string
	file: string
	declaration: PackageDeclaration
	syncOutputs: SyncOutputs
}): ListedFile['kind'] | undefined {
	const { root, file, declaration, syncOutputs } = params
	if (isPackageTestCode({ root, file, declaration })) return 'test'
	if (isProductionPath({ root, file, declaration, syncOutputs }) && !FREE_FILE_PATTERN.test(file))
		return 'production'
	return undefined
}
