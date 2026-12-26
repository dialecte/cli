/**
 * The rehearsal clones of a feature for `lot close --feature` (design 3.8 item 4): each rehearsal folder of each
 * scratch root whose marker names a hand-over folder of a lot of the feature goes to its trash when its owner is dead
 * by pid and start time and no link reaches it; a kept lot keeps its clones. Every other clone is listed with why,
 * named for `worktree prune`, and never moved. The move decides again first and writes `removing` / `removed` lines.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import { writeRemoved, writeRemoving } from '../events/cards-log.ts'
import { isLink, realPathOf } from '../file-system.ts'
import {
	REHEARSAL_FOLDER_PREFIX,
	REHEARSAL_MARKER_FILE,
	REMOVAL_ID_PREFIX,
} from '../handover/handover.constants.ts'
import { rehearsalMarkerPath } from '../handover/rehearsal-marker.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { WORKTREES_FOLDER } from '../workspace.constants.ts'
import { scratchTrashOf } from '../worktree/prune-worktrees.ts'
import { trashFolder } from '../worktree/trash.ts'
import { cardsLogFileOf } from './act-lot-prune.ts'
import {
	cloneKeptOf,
	cloneKindOf,
	cloneMarkerOf,
	cloneOwnerOf,
	whyKeepClone,
} from './clone-decision.ts'
import { CLONE_KEEP_TEXTS } from './rehearsal-clones.constants.ts'

import type { RemovalBy } from '../events/cards-log.types.ts'
import type { BackgroundSpawner } from '../worktree/worktree.types.ts'
import type { CloneKeep, CloneMarker, CloneOwner } from './clone-decision.types.ts'
import type { Keep } from './keep.types.ts'
import type { CloneReads, FeatureClone, MovedClone } from './rehearsal-clones.types.ts'

/**
 * Every rehearsal folder of `scratchRoots` decided, nothing moved.
 *
 * @intent decide each rehearsal clone a feature's close may move
 * @internal
 */
export function readFeatureClones(
	params: CloneReads & { scratchRoots: readonly string[] },
): FeatureClone[] {
	// one root spelled two ways (through a link) is read once
	return [...new Set(params.scratchRoots.map((root) => realPathOf(root)))].flatMap(
		function clonesIn(scratchRoot) {
			if (!existsSync(scratchRoot)) return []
			return readdirSync(scratchRoot)
				.filter((name) => name.startsWith(REHEARSAL_FOLDER_PREFIX))
				.sort()
				.map((name) => decideClone({ ...params, clone: join(scratchRoot, name) }))
		},
	)
}

/**
 * The clone decided by the shared clone decision (`cloneOwnerOf`, `cloneKeptOf`, `whyKeepClone`): a clone of a lot of
 * the feature goes when no rule keeps it; a clone of no lot of the feature is kept, named for `worktree prune`, unless a
 * rule that needs no owner speaks first (a link, an owner not read or not single). At the move (`plannedOwner`), the
 * planned owner's keep is read again on its folder: gone since the plan keeps.
 */
function decideClone(
	params: CloneReads & { clone: string; plannedOwner?: CloneOwner },
): FeatureClone {
	const { clone, workspace } = params
	const trash = scratchTrashOf({
		root: dirname(clone),
		worktreesFolder: join(workspace, WORKTREES_FOLDER),
	})
	const marker = cloneMarkerOf(clone)
	const read = cloneOwnerOf({ clone, lookups: params.owners, marker })
	const owner =
		read !== undefined && 'lot' in read && params.featureLots.has(realPathOf(read.lotFolder))
			? read
			: undefined
	const facts = {
		clone,
		owner: read,
		kept: cloneKeptOf({ owner, ownerAtPlan: params.plannedOwner?.lotFolder }),
		processes: params.processes,
		links: params.links,
		readStartTime: params.readStartTime,
	}
	function keptWith(keep: Keep): FeatureClone {
		return { clone, trash, owner, decision: keep }
	}
	if (owner === undefined && facts.kept === undefined) {
		// a clone of no lot of the feature: only the rules that need no owner speak first
		const early =
			isLink(clone) || (read !== undefined && !('lot' in read)) ? whyKeepClone(facts) : undefined
		return keptWith(
			early === undefined
				? { kept: otherCloneText({ clone, marker, workspace }), keepKind: 'notTarget' }
				: { kept: cloneKeepText({ keep: early, workspace }), keepKind: cloneKindOf(early) },
		)
	}
	const keep = whyKeepClone(facts)
	if (keep !== undefined)
		return keptWith({ kept: cloneKeepText({ keep, workspace }), keepKind: cloneKindOf(keep) })
	if (owner === undefined)
		return keptWith({ kept: otherCloneText({ clone, marker, workspace }), keepKind: 'notTarget' })
	return { clone, trash, owner, decision: { go: true } }
}

/** A clone of no lot of the feature: the hand-over its marker names, or why it names none; for `worktree prune`. */
function otherCloneText(params: { clone: string; marker: CloneMarker; workspace: string }): string {
	const { marker, workspace } = params
	if ('unread' in marker)
		return fillMessage({
			template: CLONE_KEEP_TEXTS.unreadable,
			values: { reason: marker.unread, workspace },
		})
	return marker.handover === undefined
		? fillMessage({
				template: CLONE_KEEP_TEXTS.noHandover,
				values: { why: markerPathOf(params.clone), workspace },
			})
		: fillMessage({
				template: CLONE_KEEP_TEXTS.otherHandover,
				values: { handover: marker.handover, workspace },
			})
}

/** Where the clone's marker is looked for, named in a keep; the clone's own when its folder cannot be listed. */
function markerPathOf(clone: string): string {
	try {
		return rehearsalMarkerPath(clone)
	} catch {
		return join(clone, '.git', REHEARSAL_MARKER_FILE)
	}
}

/** The feature's text of a clone decision's keep: each but the link's names `worktree prune`. */
function cloneKeepText(params: { keep: CloneKeep; workspace: string }): string {
	const { keep, workspace } = params
	if (keep.tag === 'link')
		return fillMessage({ template: CLONE_KEEP_TEXTS.link, values: { link: keep.link } })
	if (keep.tag === 'kept') return keep.kept
	if (keep.tag === 'unreadable')
		return fillMessage({
			template: CLONE_KEEP_TEXTS.unreadable,
			values: { reason: keep.reason, workspace },
		})
	if (keep.tag === 'unknown' || keep.tag === 'processesUnknown')
		return fillMessage({ template: CLONE_KEEP_TEXTS.unknown, values: { why: keep.why, workspace } })
	return fillMessage({
		template: keep.tag === 'alive' ? CLONE_KEEP_TEXTS.alive : CLONE_KEEP_TEXTS.process,
		values: { pid: String(keep.pid), workspace },
	})
}

/**
 * A clone the plan let go, decided again at the move on `params`' reads (the caller reads the processes, the owners and
 * the links again after the plan; the planned owner's keep is read here): its `removing` line written in its owner's repository, moved into its trash, its `removed`
 * line written, then its background removal started. Kept with why when anything changed or its `removing` line
 * cannot be written; never throws.
 *
 * @intent never move a clone on a decision older than the move, nor without its record
 * @internal
 */
export function moveClone(
	params: CloneReads & {
		planned: FeatureClone
		by: RemovalBy
		now: Date
		spawner: BackgroundSpawner
	},
): MovedClone {
	const { planned } = params
	if (!existsSync(planned.clone)) return { kept: CLONE_KEEP_TEXTS.gone, keepKind: 'gone' }
	const again = decideClone({ ...params, clone: planned.clone, plannedOwner: planned.owner })
	if ('kept' in again.decision)
		return {
			kept: fillMessage({
				template: CLONE_KEEP_TEXTS.changed,
				values: { why: again.decision.kept },
			}),
			keepKind: again.decision.keepKind,
		}
	if (again.owner === undefined)
		return {
			kept: fillMessage({
				template: CLONE_KEEP_TEXTS.changed,
				values: { why: CLONE_KEEP_TEXTS.gone },
			}),
			keepKind: 'gone',
		}
	const id = `${REMOVAL_ID_PREFIX}${randomUUID()}`
	const recorded = recordRemoving({ ...params, id, owner: again.owner })
	if ('kept' in recorded) return recorded
	const { file } = recorded
	// the background removal held until the move is recorded: a spawn that fails leaves it in the trash, recorded
	const held: Parameters<BackgroundSpawner>[0][] = []
	let trashed: string
	try {
		trashed = trashFolder({
			folder: planned.clone,
			worktreesFolder: dirname(again.trash),
			trashName: basename(again.trash),
			now: params.now,
			spawner: function hold(command) {
				held.push(command)
			},
		}).trashed
	} catch (error) {
		const reason = fillMessage({
			template: CLONE_KEEP_TEXTS.notMoved,
			values: { reason: (error as Error).message.trim(), workspace: params.workspace },
		})
		writeRemovedQuietly({
			file,
			line: { id, at: new Date().toISOString(), outcome: 'kept', reason },
		})
		return { kept: reason, keepKind: 'failed' }
	}
	writeRemovedQuietly({
		file,
		line: { id, at: new Date().toISOString(), outcome: 'trashed', trashed },
	})
	for (const command of held) startQuietly({ spawner: params.spawner, command })
	return { removed: trashed }
}

/** The clone's `removing` line written in its owner's `cards.log`: the file, or why it could not be (nothing moves). */
function recordRemoving(params: {
	workspace: string
	planned: FeatureClone
	owner: CloneOwner
	id: string
	by: RemovalBy
	now: Date
}): { file: string } | Keep {
	try {
		const file = cardsLogFileOf(params.owner.main)
		writeRemoving({
			file,
			line: {
				id: params.id,
				at: params.now.toISOString(),
				lot: params.owner.lot,
				item: 'clone',
				path: params.planned.clone,
				branch: null,
				tip: null,
				records: null,
				by: params.by,
			},
		})
		return { file }
	} catch (error) {
		return {
			kept: fillMessage({
				template: CLONE_KEEP_TEXTS.notRecorded,
				values: { reason: (error as Error).message.trim(), workspace: params.workspace },
			}),
			keepKind: 'failed',
		}
	}
}

/** The `removed` line written; one that cannot be written leaves the `removing` line, read as a crash by its readers. */
function writeRemovedQuietly(params: Parameters<typeof writeRemoved>[0]): void {
	try {
		writeRemoved(params)
	} catch {
		// the readers of cards.log read a removal without its outcome as unknown: nothing else to tell
	}
}

/** The background removal started; one that cannot start leaves the moved clone in the trash, where it is recorded. */
function startQuietly(params: {
	spawner: BackgroundSpawner
	command: Parameters<BackgroundSpawner>[0]
}): void {
	try {
		params.spawner(params.command)
	} catch {
		// the clone waits in the trash its removed line names
	}
}
