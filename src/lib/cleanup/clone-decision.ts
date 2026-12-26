/**
 * The one decision on a rehearsal clone, shared by `worktree prune` and `lot close --feature`: the lot it belongs
 * to, read from its marker and the registries, then why it stays, every remover's safety rules in one order.
 */
import { basename, dirname, posix, resolve, win32 } from 'node:path'

import { isLink, isPresent, realPathThroughAncestors } from '../file-system.ts'
import { entryOfFolder } from '../handover/handover-store-read.ts'
import { readRehearsalRun } from '../handover/live-handover-run.ts'
import { markedHandoverOf, rehearsalMarkerPath } from '../handover/rehearsal-marker.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { probeCaseInsensitive } from '../store/brief.ts'
import { storeChildOf } from '../store/lot-items.ts'
import { keptByDecisionOf } from '../store/lot-keep.ts'
import { commonFolderOfLotFolder } from '../store/lot-records.ts'
import { COMMIT_PLAN_FOLDER } from '../workspace.constants.ts'
import { linkReaching } from '../worktree/folder-links.ts'
import { processWorkingIn } from '../worktree/process-folders.ts'
import { OWNER_NOT_SINGLE } from '../worktree/worktree.constants.ts'
import { CLONE_KEEP_KINDS, OWNING_ENTRY_STATES } from './clone-decision.constants.ts'

import type { LotRecord } from '../store/lot-items.types.ts'
import type {
	CloneFacts,
	CloneKeep,
	CloneMarker,
	CloneOwner,
	CloneOwnerRead,
	OwnerLookups,
	OwnerReads,
} from './clone-decision.types.ts'
import type { KeepKind } from './keep.types.ts'

/**
 * The owner reads indexed once, for every clone a plan or an execution decides: each lot by its store folder, the lots
 * by their own worktree (real path) and branch.
 *
 * @intent read a clone's owner with one lookup per clone
 * @internal
 */
export function ownerLookupsOf(reads: OwnerReads): OwnerLookups {
	const byLotFolder = new Map<string, LotRecord>()
	const byWorktreeBranch = new Map<string, LotRecord[]>()
	for (const lot of reads.lots) {
		const child = storeChildOf({ path: lot.lotFolder })?.child
		if (child !== undefined && !byLotFolder.has(child)) byLotFolder.set(child, lot)
		if (lot.worktree === undefined || lot.branch === undefined) continue
		const key = worktreeBranchKey({ worktree: lot.worktree, branch: lot.branch })
		byWorktreeBranch.set(key, [...(byWorktreeBranch.get(key) ?? []), lot])
	}
	return { byLotFolder, byWorktreeBranch, entries: reads.entries }
}

/**
 * A clone's marker read once: the hand-over folder it names, read raw (no marker, one that does not parse or names
 * none: undefined), or why the clone or its git folder could not be read.
 *
 * @intent read a rehearsal clone's marker once for every rule that needs it
 * @internal
 */
export function cloneMarkerOf(clone: string): CloneMarker {
	// a link is never read through: it is kept first, its marker names nothing here
	if (isLink(clone)) return { handover: undefined }
	try {
		return { handover: markedHandoverOf(rehearsalMarkerPath(clone)) }
	} catch (error) {
		return { unread: (error as Error).message.trim() }
	}
}

/**
 * The lot a rehearsal clone belongs to, from its marker and the registries read once; undefined for none. The marker's
 * hand-over is a store lot folder present now (its lot, read on the spot when it is not among the reads; one gone or
 * moved aside owns nothing), or a hand-over folder a done registry entry names for exactly one lot's own worktree and
 * branch (two or more: not single). A clone or a marker that cannot be read answers why. `lookups` and `marker` are
 * the reads indexed (`ownerLookupsOf`, else `reads` indexed here) and the marker read by the caller (read here when
 * not given).
 *
 * @intent read a clone's owning lot the same way for every remover
 * @internal
 */
export function cloneOwnerOf(
	params: { clone: string; marker?: CloneMarker } & (
		| { reads: OwnerReads }
		| { lookups: OwnerLookups }
	),
): CloneOwnerRead {
	const marker = params.marker ?? cloneMarkerOf(params.clone)
	if ('unread' in marker) return marker
	const { handover } = marker
	if (handover === undefined) return undefined
	const lookups = 'lookups' in params ? params.lookups : ownerLookupsOf(params.reads)
	const named = storeChildOf({ path: handover })
	if (named !== undefined) {
		// a lot folder gone or moved aside releases its clones (KEEP 3.7)
		if (!isPresent(named.child)) return undefined
		const record = lookups.byLotFolder.get(named.child)
		return record === undefined ? ownerReadNow(named.child) : ownerOfRecord(record)
	}
	const entry = entryOfFolder({ entries: lookups.entries, folder: handover })
	if (entry === undefined || !OWNING_ENTRY_STATES.includes(entry.state)) return undefined
	const owners =
		lookups.byWorktreeBranch.get(
			worktreeBranchKey({ worktree: entry.worktree, branch: entry.branch }),
		) ?? []
	if (owners.length > 1) return { notSingle: owners.map((lot) => lot.name).join(', ') }
	return owners.length === 0 ? undefined : ownerOfRecord(owners[0])
}

/**
 * The keep of a clone's owning lot: the one read with it at the plan; at the move (`ownerAtPlan`, the folder of the lot
 * that owned it at the plan), the one read again on that folder now, whatever the owner read answers then (a folder
 * gone since the plan keeps). Undefined when not kept.
 *
 * @intent read a clone owner's keep the same way at the plan and at the move for every remover
 * @internal
 */
export function cloneKeptOf(params: {
	owner: CloneOwnerRead
	ownerAtPlan: string | undefined
}): string | undefined {
	const { owner } = params
	if (params.ownerAtPlan !== undefined) return keptByDecisionOf({ lotFolder: params.ownerAtPlan })
	return owner !== undefined && 'lot' in owner ? owner.kept : undefined
}

// dialecte-allow duplicate-read: whyKeep and whyKeepWorktree decide a worktree; this one is the rehearsal clone's own rules
/**
 * Why a rehearsal clone stays, or undefined when it may go: every remover's safety rules, in one order, each failing
 * closed. The clone a link; its owner not read or not single; its lot kept (`kept`); its run alive or not told dead;
 * the processes not known, or one working in it; the links not read, or one reaching it. The run read and the link
 * walk that throw keep it as unreadable.
 *
 * @intent never move a clone a process, a link, a run or a kept lot still needs
 * @internal
 */
export function whyKeepClone(params: CloneFacts): CloneKeep | undefined {
	const { clone, owner, processes, links } = params
	if (isLink(clone)) return { tag: 'link', link: clone }
	if (owner !== undefined && 'unread' in owner) return { tag: 'unreadable', reason: owner.unread }
	if (owner !== undefined && 'notSingle' in owner)
		return {
			tag: 'unknown',
			why: fillMessage({ template: OWNER_NOT_SINGLE, values: { lots: owner.notSingle } }),
		}
	if (params.kept !== undefined) return { tag: 'kept', kept: params.kept }
	try {
		const run = readRehearsalRun({
			markerPath: rehearsalMarkerPath(clone),
			readStartTime: params.readStartTime,
		})
		if (run.state === 'alive') return { tag: 'alive', pid: run.pid }
		if (run.state === 'unknown')
			return { tag: 'unknown', why: run.why, ...(run.pid !== undefined && { pid: run.pid }) }
		if (typeof processes === 'string') return { tag: 'processesUnknown', why: processes }
		const working = processWorkingIn({ processes, folder: clone })
		if (working !== undefined) return { tag: 'process', pid: working.pid }
		if (typeof links === 'string') return { tag: 'unknown', why: links }
		const link = linkReaching({ folder: clone, links })
		return link === undefined ? undefined : { tag: 'link', link }
	} catch (error) {
		// the clone went, or cannot be read, while it was looked at: it stays
		return { tag: 'unreadable', reason: (error as Error).message.trim() }
	}
}

/**
 * The kind a clone keep names.
 *
 * @intent name the kind of a clone keep the same way for every remover
 * @internal
 */
export function cloneKindOf(keep: CloneKeep): KeepKind {
	// a running pid whose start time cannot be compared: its text says it runs
	if (keep.tag === 'unknown' && keep.pid !== undefined) return 'inUse'
	return CLONE_KEEP_KINDS[keep.tag]
}

/** The owner a lot record of the reads names, with the keep read with it. */
function ownerOfRecord(record: LotRecord): CloneOwner {
	return {
		lot: record.name,
		lotFolder: record.lotFolder,
		main: record.main,
		...(record.kept !== undefined && { kept: record.kept }),
	}
}

/**
 * The owner of a present store lot folder outside the reads (a clone of another workspace's lot: scratch roots are
 * machine-wide), its keep read on the spot, files only: kept, damaged or gone keeps; never taken as unkept unread.
 */
function ownerReadNow(lotFolder: string): CloneOwner {
	const kept = keptByDecisionOf({ lotFolder })
	return {
		lot: basename(lotFolder),
		lotFolder,
		main: dirname(commonFolderOfLotFolder(lotFolder)),
		...(kept !== undefined && { kept }),
	}
}

/** The one key of a lot's own worktree and branch: the worktree's real path through its existing ancestors. */
function worktreeBranchKey(params: { worktree: string; branch: string }): string {
	return `${spelledAsOnDisk(params.worktree)}\n${params.branch}`
}

/**
 * A path spelled as on disk: its present part as the volume spells it, its missing folders folded to lower case when
 * that volume is case-insensitive (two spellings of one gone folder are one key there).
 */
function spelledAsOnDisk(path: string): string {
	const absolute = resolve(path)
	let present = absolute
	while (!isPresent(present) && dirname(present) !== present) present = dirname(present)
	const real = realPathThroughAncestors(absolute)
	if (present === absolute || !probeCaseInsensitive({ path: present })) return real
	const kept = realPathThroughAncestors(present)
	return `${kept}${real.slice(kept.length).toLowerCase()}`
}

/**
 * The workspace a hand-over folder sits in: the parent of its `_commit-plan`; undefined when it is in none.
 *
 * @intent find the workspace whose registries name a clone's hand-over
 * @internal
 */
export function handoverWorkspaceOf(params: {
	handover: string | undefined
	/** The platform whose paths `handover` is spelled in; default this process's. */
	platform?: NodeJS.Platform
}): string | undefined {
	const { handover } = params
	if (handover === undefined) return undefined
	const windows = (params.platform ?? process.platform) === 'win32'
	const paths = windows ? win32 : posix
	const segments = paths.resolve(handover).split(paths.sep)
	const at = segments.lastIndexOf(COMMIT_PLAN_FOLDER)
	// a bare drive (`C:`) names its current folder, not its root: no workspace
	if (at <= (windows ? 1 : 0)) return undefined
	return segments.slice(0, at).join(paths.sep) || paths.sep
}
