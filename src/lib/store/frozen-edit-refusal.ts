import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { readEvents } from '../events/read-events.ts'
import { listWorkingChanges } from '../gate-records/state-hash.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readManifest } from '../package-json.ts'
import { fileFreezeOf } from '../tdd/file-freeze.ts'
import { readPackageDeclaration } from '../tdd/package-declaration.ts'
import { hashTestCode, hashText, isPackageTestCode, readLedger } from '../tdd/tdd-files.ts'
import { REVISING_STATION } from '../tdd/tdd.constants.ts'
import { FROZEN_EDIT_AGAIN, FROZEN_EDIT_LINES } from './frozen-edit-refusal.constants.ts'
import { damagedReasonOf, readLastEnd } from './last-end.ts'
import { driftedFromEnd } from './read-drift.ts'
import { openEditStart } from './running-edit-refusal.ts'
import {
	UNCHECKED_FILES_MORE,
	UNCHECKED_FILES_SEPARATOR,
	UNCHECKED_FILES_SHOWN,
} from './station-check.constants.ts'
import { stationCheckOf, unreadRefusalLines } from './station-check.ts'
import { STORE_FILES } from './store.constants.ts'

import type { LotEvent } from '../events/event.types.ts'
import type { PackageDeclaration } from '../tdd/package-declaration.types.ts'
import type { TddLedger } from '../tdd/tdd.types.ts'
import type {
	FrozenComparison,
	FrozenEditFile,
	FrozenEditParams,
	FrozenUnreadParams,
	LedgerStanding,
	UnreadCheck,
} from './frozen-edit-refusal.types.ts'
import type { StationCheck } from './station-check.types.ts'

/**
 * The check of the frozen test code since the lot's last station end: `edited` while a test-code file differs from the
 * freeze the ledger held at that end (a later red never erases the edit), or changed under a ledger that is not the one
 * that end read; `unread` when a read it needs fails; `unchecked`, with why, when what is left of the comparison point
 * cannot settle it. With a test-writer running only the ledger's identity is compared. It does not reuse
 * `runningEditRefusal`: that one refuses on the open edit station itself, this one reads the ends and the ledger.
 */
export function frozenEditRefusal(params: FrozenEditParams): StationCheck {
	const { worktree } = params.input.identity
	if (worktree === null) return { kind: 'clear' }
	return stationCheckOf<StationCheck>({
		make: () => checkOf({ ...params, worktree }),
		unreadLinesOf: (problem) =>
			unreadFrozenLinesOf({
				...params,
				lot: params.input.identity.name,
				root: worktree,
				problem,
			}),
	})
}

/** The check of a lot with a worktree; a damaged line of the events leaves a clear answer unsettled. */
function checkOf(params: FrozenEditParams & { worktree: string }): StationCheck {
	const { lotFolder, input, worktree } = params
	// a test-writer's own end closes its start, and a station that ends while a test-writer edits is not blamed for its work
	const writing = openEditStart({ lotFolder, input })?.station === REVISING_STATION
	if (!existsSync(worktree)) return goneCheckOf({ lotFolder, writing })
	const last = readLastEnd({ lotFolder, worktree })
	const check: StationCheck =
		last.kind === 'none' ? { kind: 'clear' } : comparedCheckOf({ ...params, last, writing })
	return namingDamage({ check, damaged: last.damaged })
}

/** The check once the worktree folder is gone: nothing is left to compare an end with; git is not asked. */
function goneCheckOf(params: { lotFolder: string; writing: boolean }): StationCheck {
	const { events, damaged } = readEvents({ file: join(params.lotFolder, STORE_FILES.events) })
	const ended = events.some((event) => event.kind === 'station.end')
	const check: StationCheck =
		ended && !params.writing
			? { kind: 'unchecked', reason: FROZEN_EDIT_LINES.noWorktree }
			: { kind: 'clear' }
	return namingDamage({ check, damaged })
}

/** A clear answer over a damaged line is not one: that line may be the last end, or a test-writer's. */
function namingDamage(params: { check: StationCheck; damaged: number }): StationCheck {
	const reason = damagedReasonOf({ damaged: params.damaged })
	if (params.check.kind !== 'clear' || reason === undefined) return params.check
	return { kind: 'unchecked', reason }
}

/** The comparison with the last end, by how the ledger stands to the one it read. The ledger is read before the tree is judged. */
function comparedCheckOf(comparison: FrozenComparison & { writing: boolean }): StationCheck {
	const { worktree, last, writing } = comparison
	const ledger = readLedger(worktree)
	if ('failure' in ledger) throw new Error(ledger.failure)
	const count = countOf(last.end)
	// no entry at any end: every file reads never, nothing was frozen
	if (count === 0 && !last.earlierCount) return { kind: 'clear' }
	const standing = standingOf({ ledger, end: last.end, count })
	if (writing)
		return standing === 'other'
			? { kind: 'unchecked', reason: otherLedgerReason(last.end) }
			: { kind: 'clear' }
	if (standing === 'other') return otherCheckOf(comparison)
	if (standing === 'uncounted') return uncountedCheckOf(comparison)
	const frozen = { ...ledger, entries: ledger.entries.slice(0, count) }
	return sameCheckOf({ ...comparison, frozen })
}

/** The ledger entry count the end recorded; undefined when it recorded none. */
function countOf(end: LotEvent): number | undefined {
	const count = end.ledgerEntries
	return typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : undefined
}

/** Another ledger: a count of 0 after an end that counted entries, fewer entries, or another entry at the count. */
function standingOf(params: {
	ledger: TddLedger
	end: LotEvent
	count: number | undefined
}): LedgerStanding {
	const { ledger, end, count } = params
	if (count === undefined) return 'uncounted'
	if (count === 0 || ledger.entries.length < count) return 'other'
	return hashText(JSON.stringify(ledger.entries[count - 1])) === end.ledgerTail ? 'same' : 'other'
}

/** The same ledger: the changed test files that differ from their freeze at the count are edited. */
function sameCheckOf(comparison: FrozenComparison & { frozen: TddLedger }): StationCheck {
	const { worktree, last, frozen } = comparison
	const changed = changedTestFiles(comparison)
	if (!Array.isArray(changed)) return changed
	const listed = changed.flatMap(function listedOf({ file }): FrozenEditFile[] {
		const hash = hashTestCode({ root: worktree, file })
		const freeze = fileFreezeOf({ ledger: frozen, file, hash })
		if (freeze.kind === 'edited') return [{ state: 'frozen', file }]
		if (freeze.kind === 'editedOpen') return [{ state: 'open', file }]
		return []
	})
	if (listed.length === 0) return { kind: 'clear' }
	const atEnd = comparison.moment === 'end'
	const head = atEnd ? FROZEN_EDIT_LINES.headEnd : FROZEN_EDIT_LINES.headCommit
	const held = atEnd ? FROZEN_EDIT_LINES.routeEnd : FROZEN_EDIT_LINES.routeCommit
	const route = 'held' in last.tree ? held : FROZEN_EDIT_LINES.routeNoTree
	return { kind: 'edited', lines: editedLinesOf({ ...comparison, head, route, listed }) }
}

/** Another ledger: a changed test file is refused while the tree is held; with none, the other ledger is named. */
function otherCheckOf(comparison: FrozenComparison): StationCheck {
	const { last } = comparison
	if ('lost' in last.tree)
		return {
			kind: 'unchecked',
			reason: fillMessage({
				template: FROZEN_EDIT_LINES.bothLost,
				values: { tree: last.tree.lost },
			}),
		}
	const listed = changedTestFiles(comparison)
	if (!Array.isArray(listed)) return listed
	if (listed.length === 0) return { kind: 'unchecked', reason: otherLedgerReason(last.end) }
	const atEnd = comparison.moment === 'end'
	const head = atEnd ? FROZEN_EDIT_LINES.headOtherEnd : FROZEN_EDIT_LINES.headOtherCommit
	const route = FROZEN_EDIT_LINES.routeOther
	return { kind: 'edited', lines: editedLinesOf({ ...comparison, head, route, listed }) }
}

/** No count recorded (an older cli): the changed test files are named, none refused. */
function uncountedCheckOf(comparison: FrozenComparison): StationCheck {
	const { last } = comparison
	if ('lost' in last.tree) return { kind: 'unchecked', reason: last.tree.lost }
	const changed = changedTestFiles(comparison)
	if (!Array.isArray(changed)) return changed
	const files = changed.map((each) => each.file)
	if (files.length === 0) return { kind: 'clear' }
	const reason = fillMessage({
		template: FROZEN_EDIT_LINES.noCount,
		values: { ...endValues(last.end), files: shownFiles(files) },
	})
	return { kind: 'unchecked', reason }
}

/**
 * The test-code files changed since the last end: those drifted from its tree, or the uncommitted ones when the tree is
 * lost; the `unread` check when the declaration, which names the test code, cannot be read.
 */
function changedTestFiles(comparison: FrozenComparison): FrozenEditFile[] | UnreadCheck {
	const { worktree, last } = comparison
	const changed =
		'held' in last.tree
			? driftedFromEnd({ root: worktree, tree: last.tree.held })
			: listWorkingChanges(worktree)
					.filter((file) => existsSync(join(worktree, file)))
					.sort()
	// read only when a file differs: with nothing to judge, an unread declaration refuses nothing
	if (changed.length === 0) return []
	const read = comparison.declaration
		? { declaration: comparison.declaration }
		: readDeclarationOrProblem(worktree)
	if ('problem' in read) {
		const lot = comparison.input.identity.name
		const { problem } = read
		return {
			kind: 'unread',
			lines: unreadFrozenLinesOf({ ...comparison, lot, root: worktree, problem }),
		}
	}
	const { declaration } = read
	return changed
		.filter((file) => isPackageTestCode({ root: worktree, file, declaration }))
		.map((file) => ({ state: 'changed', file }))
}

/** A manifest that does not read is named without a way out: the refusal's own route says it. */
function readDeclarationOrProblem(
	root: string,
): { declaration: PackageDeclaration } | { problem: string } {
	const manifest = readManifest({ root })
	if ('unread' in manifest) return { problem: manifest.unread.text }
	const read = readPackageDeclaration({ root })
	return 'unread' in read ? { problem: read.unread.text } : read
}

/** The files a reason names: the first ones, then the count of the rest. */
function shownFiles(files: string[]): string {
	const shown = files.slice(0, UNCHECKED_FILES_SHOWN)
	const rest = files.length - shown.length
	const more = fillMessage({ template: UNCHECKED_FILES_MORE, values: { count: String(rest) } })
	return [...shown, ...(rest > 0 ? [more] : [])].join(UNCHECKED_FILES_SEPARATOR)
}

/** The run and time of an end, as the lines name it. */
function endValues(end: LotEvent): { run: string; at: string } {
	return { run: String(end.run), at: end.at }
}

function otherLedgerReason(end: LotEvent): string {
	return fillMessage({ template: FROZEN_EDIT_LINES.otherLedger, values: endValues(end) })
}

/** The lines of a refusal over changed test code: the head naming the last end, one line per file, the route. */
function editedLinesOf(
	params: FrozenComparison & { head: string; route: string; listed: FrozenEditFile[] },
): string[] {
	const { last, listed } = params
	const tree = 'held' in last.tree ? last.tree.held : ''
	return [
		fillMessage({
			template: params.head,
			values: {
				verb: params.verb,
				station: params.moment === 'end' ? params.station : '',
				lot: params.input.identity.name,
				...endValues(last.end),
			},
		}),
		...listed.map((each) =>
			fillMessage({
				template: FROZEN_EDIT_LINES.file,
				values: { state: each.state, file: each.file },
			}),
		),
		fillMessage({
			template: params.route,
			values: { tree, again: FROZEN_EDIT_AGAIN[params.moment] },
		}),
	]
}

/** The lines of a refusal over a read that failed: what it leaves unknown, the read, the route. */
export function unreadFrozenLinesOf(params: FrozenUnreadParams): string[] {
	const { problem } = params
	const atEnd = params.moment === 'end'
	const head = fillMessage({
		template: atEnd ? FROZEN_EDIT_LINES.unreadEnd : FROZEN_EDIT_LINES.unreadCommit,
		values: {
			verb: params.verb,
			station: params.moment === 'end' ? params.station : '',
			lot: params.lot,
			problem,
		},
	})
	const route = atEnd ? FROZEN_EDIT_LINES.unreadRouteEnd : FROZEN_EDIT_LINES.unreadRouteCommit
	const { lotFolder, root } = params
	return unreadRefusalLines({ head, route, problem, lotFolder, root })
}
