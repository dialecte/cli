/**
 * The path moves of `dialecte lot brief` (SCE-1): a brief's commit entries read, the signer and place of a move, the
 * moves judged against the lot's effective scope and the paths its worktree committed, and the lines a move prints.
 */
import { existsSync } from 'node:fs'
import { basename } from 'node:path'

import { listLotChangePaths } from '../lib/git.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { moveFaultOf, moveSetOf, unplacedCommittedOf } from '../lib/store/brief-moves.ts'
import { normaliseScopeEntry } from '../lib/store/brief-scope.ts'
import { readIdentity } from '../lib/store/identity.ts'
import { lotScopeOf } from '../lib/store/lot-records.ts'
import { isCoveredBy } from '../lib/store/scope-changes.ts'
import { mainCheckoutPlaceOf, signerRefusalOf } from '../lib/store/signer-rules.ts'
import { resolveTddBase } from '../lib/tdd/tdd-base.ts'
import { LOT_BRIEF_LINES } from './lot-brief.constants.ts'

import type { LotStatusScope } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { EntryPaths, MoveFault, PathMove } from '../lib/store/brief-moves.types.ts'
import type { BriefLot } from '../lib/store/brief.types.ts'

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

// dialecte-allow duplicate-read: a move takes a person or the orchestrator, where `personSignerRefusal` takes a person only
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
 * effective scope (`isCoveredBy`), an unreadable scope refused; then the lot's committed paths read in its worktree and
 * the whole move set judged by `moveFaultOf`. The moves, or the refusal's line.
 */
export function judgedMovesOf(params: {
	lotFolder: string
	before: EntryPaths
	after: EntryPaths
}): { moves: PathMove[] } | { refusal: string } {
	const { lotFolder, before, after } = params
	const lot = basename(lotFolder)
	const scope = lotScopeOf({ lotFolder })
	const effective = scope.effective
	if (effective === null) return { refusal: scopeUnreadLineOf({ lot, scope }) }
	const outside = moveSetOf({ before, after, committed: [] }).find(
		(move) =>
			move.to !== undefined && !effective.some((entry) => isCoveredBy({ path: move.path, entry })),
	)
	if (outside !== undefined)
		return {
			refusal: LOT_BRIEF_LINES.moveOutsideScope
				.replaceAll('{path}', () => outside.path)
				.replaceAll('{lot}', () => lot),
		}
	const committed = committedPathsOf({ lotFolder })
	if ('failure' in committed)
		return {
			refusal: LOT_BRIEF_LINES.committedUnread
				.replace('{lot}', () => lot)
				.replace('{reason}', () => committed.failure),
		}
	const moves = moveSetOf({ before, after, committed: committed.paths })
	const fault = moveFaultOf({ moves, before, committed: committed.paths })
	if (fault !== undefined) return { refusal: moveFaultLineOf(fault) }
	const unplaced = unplacedCommittedOf({ before, after, committed: committed.paths })
	if (unplaced === undefined) return { moves }
	return {
		refusal: LOT_BRIEF_LINES.inFlightUnplaced
			.replace('{path}', () => unplaced)
			.replace('{entry}', String(before.length)),
	}
}

/**
 * The line of a scope with no effective entries: the count of its lines that do not read, or the damage line when the
 * record holds no count.
 */
function scopeUnreadLineOf(params: { lot: string; scope: LotStatusScope }): string {
	const { lot, scope } = params
	if (scope.unreadable === undefined) return LOT_BRIEF_LINES.damaged.replaceAll('{lot}', () => lot)
	return LOT_BRIEF_LINES.moveScopeUnread
		.replaceAll('{lot}', () => lot)
		.replace('{count}', String(scope.unreadable))
}

/**
 * The paths the lot committed: its lot base against its branch HEAD, read in the lot's own worktree as land reads them
 * (both sides of a rename, deletions); the failure when the lot names no worktree, its worktree is missing (checked
 * before any git read there), its base does not read, or its base is head-kind (land refuses it too).
 */
function committedPathsOf(params: {
	lotFolder: string
}): { paths: string[] } | { failure: string } {
	const worktree = readIdentity(params)?.worktree
	if (typeof worktree !== 'string') return { failure: LOT_BRIEF_LINES.noWorktree }
	if (!existsSync(worktree))
		return { failure: LOT_BRIEF_LINES.missingWorktree.replace('{path}', () => worktree) }
	const base = resolveTddBase({ root: worktree, packageJson: readPackageJson(worktree) })
	if ('failure' in base) return base
	if (base.kind === 'head') return { failure: LOT_BRIEF_LINES.headBase }
	try {
		return { paths: listLotChangePaths({ root: worktree, from: base.commit, to: 'HEAD' }) }
	} catch (error) {
		return { failure: (error as Error).message }
	}
}

// dialecte-allow duplicate-read: one move fault's line, where `briefFaultLines` orders every check of a new brief
/** The line of a refused move: refusal (1) names the committed path, refusal (2) the entry (1-based). */
function moveFaultLineOf(fault: MoveFault): string {
	if (fault.kind === 'owned')
		return LOT_BRIEF_LINES.movedOwned
			.replace('{path}', () => fault.path)
			.replace('{entry}', String(fault.entry + 1))
	return LOT_BRIEF_LINES.movedCommitted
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

// dialecte-allow duplicate-read: a path move between commit entries, where `movedLines` prints a moved tdd case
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
