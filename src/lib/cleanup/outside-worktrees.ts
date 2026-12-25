/**
 * The worktrees made outside the engine: registered ones that nothing of the engine claims. Names only: no worktree
 * is read, its status and its size included.
 */
import { isAtOrInsideReal, realPathOf, realPathThroughAncestors } from '../file-system.ts'
import { readLotItems } from '../store/lot-items.ts'
import { locateStore } from '../store/store-folder.ts'
import { listWorktrees } from '../worktree/add-worktree.ts'
import { isParked } from '../worktree/trash.ts'
import { recordedThrowawayPathsOf } from './lot-prune-facts.ts'
import { SWEEP_OUTSIDE_FAILED } from './sweep-settled.constants.ts'
import { sweepFailureOf } from './sweep-settled.ts'

import type { ListedWorktree } from '../worktree/worktree.types.ts'
import type { OutsideRead } from './sweep-settled.types.ts'

// dialecte-allow duplicate-read: the plan's private reader of that name lists numbered folders no plan entry holds; this counts any worktree nothing claims
/**
 * The repository's registered worktrees that are not its main checkout, not a claimed path (a lot's worktree, a
 * recorded throwaway, a hand-over entry's), not parked in the pool or the trash and not under a scratch root.
 *
 * @intent count the worktrees made outside the engine
 * @internal
 */
export function outsideWorktreesOf(params: {
	worktrees: readonly ListedWorktree[]
	owned: {
		/** The repository's main checkout: the workspace's `.worktrees/` is beside it. */
		main: string
		paths: readonly string[]
		scratchRoots: readonly string[]
	}
}): ListedWorktree[] {
	const { worktrees, owned } = params
	// a claimed worktree may be gone from disk, its lot naming it through a link
	const claimed = new Set([owned.main, ...owned.paths].map(realPathThroughAncestors))
	return worktrees.filter(
		({ path }) =>
			!claimed.has(realPathThroughAncestors(path)) &&
			!isParked({ path, main: owned.main }) &&
			!owned.scratchRoots.some((folder) => isAtOrInsideReal({ path, folder })),
	)
}

// dialecte-allow duplicate-read: not the plan's numbered-folder reader: this gathers the store's claims for the verbs' count
/**
 * The outside worktrees of a repository, by real path: claimed are what its store's lots and hand-over entries name.
 * None for a folder in no git repository: the verb itself refuses it. A read that breaks (another lot's records) is
 * said in one line, never thrown.
 *
 * @intent count the outside worktrees beside a verb without ever stopping it
 * @internal
 */
export function readOutsideWorktrees(params: {
	repository: string
	scratchRoots: readonly string[]
}): OutsideRead {
	try {
		return { worktrees: outsideOf(params) }
	} catch (error) {
		return { unread: sweepFailureOf({ template: SWEEP_OUTSIDE_FAILED, error }) }
	}
}

/** The outside worktrees of a repository, read from its store. */
function outsideOf(params: {
	repository: string
	scratchRoots: readonly string[]
}): ListedWorktree[] {
	if (locateStore({ from: params.repository }) === undefined) return []
	const worktrees = listWorktrees(params.repository)
	const { lots, entries } = readLotItems({ repository: params.repository })
	const paths = [
		...lots.flatMap((lot) => [
			...(lot.worktree === undefined ? [] : [lot.worktree]),
			...recordedThrowawayPathsOf({ lotFolder: lot.lotFolder }),
		]),
		...entries.map((entry) => entry.worktree),
	]
	// git lists the main checkout first
	const owned = { main: worktrees[0].path, paths, scratchRoots: params.scratchRoots }
	return outsideWorktreesOf({ worktrees, owned }).map(({ path, branch }) => ({
		path: realPathOf(path),
		branch,
	}))
}
