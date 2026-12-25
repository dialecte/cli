/** The commit-set verdict: which commit of the brief's commit list an index holds (pure). */
import { entryOf, lotOverlapsOf } from '../store/brief-scope.ts'

import type { BriefLot } from '../store/brief.types.ts'
import type {
	DeclaredCommit,
	DeclaredCommitParams,
	EntryState,
	ListedEntry,
} from './hook-declared-commit.types.ts'

/**
 * The verdict of a commit against the commit list: `whole` when nothing is left out; else the last committed entry
 * when the left entries are the tail of the touching ones and no entry is cut in two; else a refusal. First, a held
 * path in no entry refuses every commit, whole included (`unplaced`, each such path named, sorted). Then the
 * refusals: no base branch (`no-base`); overlapping entries (`overlap`); an entry cut in two (`split`); a cut entry's
 * path staged in a state the disk does not hold (`reverted`); an earlier entry left out while a later one is committed
 * (`order`); nothing of the list committed (`empty`).
 */
export function declaredCommitOf(params: DeclaredCommitParams): DeclaredCommit {
	const { lots, work, done, left, baseKind } = params
	const unplaced = unplacedPathsOf({ lots, paths: [...work, ...done, ...left] })
	if (unplaced.length > 0) return { kind: 'refused', reason: 'unplaced', paths: unplaced }
	if (left.length === 0) return { kind: 'whole' }
	if (baseKind === 'head')
		return {
			kind: 'refused',
			reason: 'no-base',
			entry: entryOf({ lots, path: left[0] }),
			paths: left,
		}
	const [overlap] = lotOverlapsOf(lots)
	if (overlap)
		return {
			kind: 'refused',
			reason: 'overlap',
			earlier: overlap.earlier,
			later: overlap.later,
			shared: overlap.shared,
		}

	const doneSet = new Set(done)
	const leftSet = new Set(left)
	const workSet = new Set(work)
	const entries = entriesOf({ lots, work, left, doneSet, leftSet })

	const split = entries.find((entry) => entry.state === 'split')
	if (split) {
		const reverted = revertedPathsOf({ paths: split.leftPaths, doneSet, workSet })
		if (reverted.length > 0)
			return { kind: 'refused', reason: 'reverted', entry: split.index, paths: reverted }
		return {
			kind: 'refused',
			reason: 'split',
			entry: split.index,
			paths: split.leftPaths,
		}
	}

	const touching = entries.filter((entry) => entry.state !== 'idle')
	const firstLeft = touching.findIndex((entry) => entry.state === 'left')
	const gap =
		firstLeft === -1
			? undefined
			: touching.slice(firstLeft).find((entry) => entry.state === 'committed')
	if (gap)
		return {
			kind: 'refused',
			reason: 'order',
			entry: touching[firstLeft].index,
			paths: touching[firstLeft].leftPaths,
		}

	const committed = touching.filter((entry) => entry.state === 'committed')
	if (committed.length === 0)
		return { kind: 'refused', reason: 'empty', entry: touching[0]?.index, paths: left }
	const index = committed[committed.length - 1].index
	return {
		kind: 'declared',
		index,
		of: lots.length,
		message: lots[index].message,
	}
}

/** The paths no entry holds (`entryOf` undefined), each once, sorted. */
function unplacedPathsOf(params: { lots: BriefLot[]; paths: string[] }): string[] {
	const { lots, paths } = params
	return [...new Set(paths)].filter((path) => entryOf({ lots, path }) === undefined).sort()
}

/** An entry's state: `idle` with no touched path, `left` with none staged, `committed` with all staged and none left, else `split`. */
function stateOf(params: {
	paths: string[]
	doneSet: Set<string>
	leftSet: Set<string>
}): EntryState {
	const { paths, doneSet, leftSet } = params
	if (paths.length === 0) return 'idle'
	if (!paths.some((path) => doneSet.has(path))) return 'left'
	if (paths.every((path) => doneSet.has(path)) && !paths.some((path) => leftSet.has(path)))
		return 'committed'
	return 'split'
}

/** The left paths staged then changed back to the base on disk: in `done`, not in `work`. */
function revertedPathsOf(params: {
	paths: string[]
	doneSet: Set<string>
	workSet: Set<string>
}): string[] {
	const { paths, doneSet, workSet } = params
	return paths.filter((path) => doneSet.has(path) && !workSet.has(path))
}

/** Each entry of the list with the touched paths it owns (`entryOf`: an unplaced path is owned by none), its state and the paths it leaves. */
function entriesOf(params: {
	lots: BriefLot[]
	work: string[]
	left: string[]
	doneSet: Set<string>
	leftSet: Set<string>
}): ListedEntry[] {
	const { lots, work, left, doneSet, leftSet } = params
	const touched = [...new Set([...work, ...left])]
	return lots.map(function entryOfIndex(_lot, index) {
		const paths = touched.filter((path) => entryOf({ lots, path }) === index)
		return {
			index,
			paths,
			state: stateOf({ paths, doneSet, leftSet }),
			leftPaths: paths.filter((path) => leftSet.has(path)),
		}
	})
}
