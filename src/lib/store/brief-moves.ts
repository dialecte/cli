/** A brief's path moves judged against the lot's committed paths (SCE-1 D3); pure, the caller reads git. */
import { entryOf } from './brief-scope.ts'

import type { EntryOwners, EntryPaths, MoveFault, PathMove } from './brief-moves.types.ts'

/**
 * The committed paths each entry of `lots` (the stored brief's) owns, as past verdicts filed them: the entry
 * `entryOf` gives, and the last existing entry for a committed path no entry names. An entry appended later owns
 * nothing.
 */
export function ownersOf(params: { lots: EntryPaths; committed: readonly string[] }): EntryOwners {
	const { lots, committed } = params
	const owners: EntryOwners = lots.map(() => [])
	for (const path of committed) owners[entryOf({ lots, path }) ?? lots.length - 1]?.push(path)
	return owners
}

/**
 * The paths whose entry changes from `before` to `after` (`entryOf` on each list), over every path either list names
 * and every committed path (a file below a folder entry that moves moves with it), sorted; no committed path gives
 * the named part alone, which needs no git read.
 */
export function moveSetOf(params: {
	before: EntryPaths
	after: EntryPaths
	committed: readonly string[]
}): PathMove[] {
	const { before, after } = params
	const named = [...before, ...after].flatMap((entry) => entry.paths)
	return [...new Set([...named, ...params.committed])].sort().flatMap(function moveOf(path) {
		const from = entryOf({ lots: before, path })
		const to = entryOf({ lots: after, path })
		return from === to ? [] : [{ path, from, to }]
	})
}

/**
 * The first refusal of a move set, in order: (1) a committed moved path whose owner (`ownersOf` on `before`) is not
 * its new entry - so a committed path in no entry passes into the last existing entry only; then (2) an uncommitted
 * moved path whose old or new entry owns a committed path. Undefined when the moves pass.
 */
export function moveFaultOf(params: {
	moves: readonly PathMove[]
	before: EntryPaths
	committed: readonly string[]
}): MoveFault | undefined {
	const { moves, committed } = params
	const owners = ownersOf({ lots: params.before, committed })
	const moved = moves
		.filter((move) => committed.includes(move.path))
		.map((move) => ({ ...move, owner: owners.findIndex((paths) => paths.includes(move.path)) }))
		.find((move) => move.owner !== move.to)
	if (moved !== undefined)
		return { kind: 'committed', path: moved.path, owner: moved.owner, to: moved.to }
	const owned = moves
		.filter((move) => !committed.includes(move.path))
		.map((move) => ({
			path: move.path,
			entry: [move.from, move.to].find((entry) => (owners[entry ?? -1]?.length ?? 0) > 0),
		}))
		.find((move) => move.entry !== undefined)
	return owned?.entry === undefined
		? undefined
		: { kind: 'owned', path: owned.path, entry: owned.entry }
}

/**
 * The committed path an append leaves in no entry (SCE-1 D3, the in-flight target stays put): an appended entry would
 * become the last one, and the next brief would read that path as owned by it. Undefined when nothing is appended or
 * every committed path sits in an entry of `after`.
 */
export function unplacedCommittedOf(params: {
	before: EntryPaths
	after: EntryPaths
	committed: readonly string[]
}): string | undefined {
	const { before, after } = params
	if (after.length <= before.length) return undefined
	return params.committed.find((path) => entryOf({ lots: after, path }) === undefined)
}
