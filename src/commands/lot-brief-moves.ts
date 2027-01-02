/**
 * The path moves of `dialecte lot brief` (SCE-1): a brief's commit entries read, the signer and place of a move, the
 * moves judged against the lot's effective scope and committed paths, and the lines a move prints.
 */
import { basename } from 'node:path'

import { moveFaultOf, moveSetOf, unplacedCommittedOf } from '../lib/store/brief-moves.ts'
import { normaliseScopeEntry } from '../lib/store/brief-scope.ts'
import { isCoveredBy } from '../lib/store/scope-changes.ts'
import { mainCheckoutPlaceOf, signerRefusalOf } from '../lib/store/signer-rules.ts'
import { LOT_BRIEF_JUDGE_REFUSALS } from './lot-brief-judge.constants.ts'
import { LOT_BRIEF_LINES } from './lot-brief.constants.ts'

import type { EntryPaths, MoveFault, PathMove } from '../lib/store/brief-moves.types.ts'
import type { BriefLot } from '../lib/store/brief.types.ts'
import type { CommittedRead, ScopeRead } from './lot-brief-judge.types.ts'

/** The commit entries of a brief's `lots`, read as far as they read (each entry's text paths, normalised). */
export function entryPathsOf(value: unknown): EntryPaths {
	return itemsOf(value).map(function entryPaths(item) {
		return { paths: textPathsOf(item).map(normaliseScopeEntry) }
	})
}

/** Whether the new entries move a path: an entry appended, or a path in another entry (or in none) than before. */
export function isMoving(params: { before: EntryPaths; after: EntryPaths }): boolean {
	const { before, after } = params
	return after.length > before.length || moveSetOf({ before, after, committed: [] }).length > 0
}

/** The text paths of a commit entry, as the brief writes them. */
function textPathsOf(item: Record<string, unknown>): string[] {
	const paths: unknown[] = Array.isArray(item.paths) ? item.paths : []
	return paths.filter((path): path is string => typeof path === 'string')
}

/**
 * Each normalised entry path of the briefs' `lots`, given oldest first, to its spelling in the newest brief naming it:
 * a folder path keeps the trailing `/` the brief writes.
 */
export function writtenPathsOf(lists: unknown[]): Map<string, string> {
	return new Map(
		lists
			.flatMap((value) => itemsOf(value).flatMap(textPathsOf))
			.map((path) => [normaliseScopeEntry(path), path] as const),
	)
}

/**
 * Why the signer cannot move paths (SCE-1 D4): `--by` reads as the lot's session or a station, no main checkout of the
 * lot's repository is found, or the verb does not run from it; undefined for a person or the orchestrator there. No
 * lot worktree is read.
 */
export function moveSignerRefusalOf(params: {
	cwd: string
	lotFolder: string
	by: string
}): string | undefined {
	const lot = basename(params.lotFolder)
	if (signerRefusalOf({ form: 'brief.move', by: params.by }) !== undefined)
		return LOT_BRIEF_LINES.moveSigner.replace('{lot}', () => lot).replace('{by}', () => params.by)
	const place = mainCheckoutPlaceOf({ cwd: params.cwd, lotFolder: params.lotFolder })
	if (place === undefined) return LOT_BRIEF_LINES.noMainCheckout.replaceAll('{lot}', () => lot)
	if (place.here) return undefined
	return LOT_BRIEF_LINES.movePlace.replace('{lot}', () => lot).replace('{main}', () => place.main)
}

/**
 * The moves of a brief that passed its field checks, judged (SCE-1 D2, D3): each placed path covered by the lot's
 * effective scope (`isCoveredBy`), an unreadable scope refused; then the lot's committed paths, read only once the
 * scope check passes, and the whole move set judged by `moveFaultOf`. The moves, or the bare refusal.
 */
export function judgedMovesOf(params: {
	lot: string
	before: EntryPaths
	after: EntryPaths
	scope: () => ScopeRead
	committed: () => CommittedRead
}): { moves: PathMove[] } | { refusal: string } {
	const { lot, before, after } = params
	const scope = params.scope()
	if ('unreadable' in scope)
		return {
			refusal: LOT_BRIEF_JUDGE_REFUSALS.scopeUnread
				.replaceAll('{lot}', () => lot)
				.replace('{count}', String(scope.unreadable)),
		}
	const outside = moveSetOf({ before, after, committed: [] }).find(
		(move) =>
			move.to !== undefined &&
			!scope.entries.some((entry) => isCoveredBy({ path: move.path, entry })),
	)
	if (outside !== undefined)
		return {
			refusal: LOT_BRIEF_JUDGE_REFUSALS.outsideScope
				.replaceAll('{path}', () => outside.path)
				.replaceAll('{lot}', () => lot),
		}
	const committed = params.committed()
	if ('failure' in committed)
		return {
			refusal: LOT_BRIEF_JUDGE_REFUSALS.committedUnread
				.replace('{lot}', () => lot)
				.replace('{reason}', () => committed.failure),
		}
	const moves = moveSetOf({ before, after, committed: committed.paths })
	const fault = moveFaultOf({ moves, before, committed: committed.paths })
	if (fault !== undefined) return { refusal: moveFaultTextOf(fault) }
	const unplaced = unplacedCommittedOf({ before, after, committed: committed.paths })
	if (unplaced === undefined) return { moves }
	return {
		refusal: LOT_BRIEF_JUDGE_REFUSALS.inFlightUnplaced
			.replace('{path}', () => unplaced)
			.replace('{entry}', String(before.length)),
	}
}

// dialecte-allow duplicate-read: one move fault's text, where `judgeNewBrief` orders every check of a new brief
/** The bare refusal of a move: refusal (1) names the committed path, refusal (2) the entry (1-based). */
function moveFaultTextOf(fault: MoveFault): string {
	if (fault.kind === 'owned')
		return LOT_BRIEF_JUDGE_REFUSALS.movedOwned
			.replace('{path}', () => fault.path)
			.replace('{entry}', String(fault.entry + 1))
	return LOT_BRIEF_JUDGE_REFUSALS.movedCommitted
		.replace('{path}', () => fault.path)
		.replace('{owner}', String(fault.owner + 1))
		.replace(
			'{to}',
			fault.to === undefined
				? LOT_BRIEF_LINES.noEntry
				: LOT_BRIEF_LINES.entry.replace('{entry}', String(fault.to + 1)),
		)
}

/**
 * What the moves say (SCE-1 D5), one line each, entries 1-based, each path as the brief writes it; an entry appended
 * after the `kept` existing ones is announced with its message just before its first line.
 */
export function movedLinesOf(params: {
	moves: PathMove[]
	lots: BriefLot[]
	kept: number
	written: Map<string, string>
}): string[] {
	const { moves, written } = params
	const announced = appendedLinesOf(params)
	return moves.flatMap(function linesOf(move, index) {
		const line = movedLineOf({ move, path: written.get(move.path) ?? move.path })
		const appended = announced.get(index)
		return appended === undefined ? [line] : [appended, line]
	})
}

/** Each appended entry's announcement, keyed by the index of the first move into it. */
function appendedLinesOf(params: {
	moves: PathMove[]
	lots: BriefLot[]
	kept: number
}): Map<number, string> {
	const { moves, kept } = params
	return new Map(
		params.lots.slice(kept).flatMap(function announcementOf(lot, offset) {
			const entry = kept + offset
			const first = moves.findIndex((move) => move.to === entry)
			if (first < 0) return []
			const line = LOT_BRIEF_LINES.appended
				.replace('{entry}', String(entry + 1))
				.replace('{message}', () => lot.message)
			return [[first, line] as const]
		}),
	)
}

/** What one move says, entries 1-based: moved between entries, placed from no entry, or removed from one. */
function movedLineOf(params: { move: PathMove; path: string }): string {
	const { move } = params
	const template =
		move.from === undefined
			? LOT_BRIEF_LINES.placed
			: move.to === undefined
				? LOT_BRIEF_LINES.removed
				: LOT_BRIEF_LINES.moved
	return template
		.replace('{path}', () => params.path)
		.replace('{from}', String((move.from ?? 0) + 1))
		.replace('{to}', String((move.to ?? 0) + 1))
}

/** The items of a brief list, each an object (a malformed one read as empty). */
export function itemsOf(value: unknown): Record<string, unknown>[] {
	return Array.isArray(value)
		? value.map((item: unknown) =>
				item !== null && typeof item === 'object' ? (item as Record<string, unknown>) : {},
			)
		: []
}
