/**
 * `dialecte worktree prune`: per repository of the workspace, the worktrees and local branches whose
 * work landed and whose removal loses no commit (`readLostWork`), the hand-over folders already committed, and the
 * rehearsal clones left behind - each with the command that removes it, with its absolute `cd`. A store lot's items
 * (its worktree, review throwaways, branches) are never removed here: an open lot's are kept with `lot <full name>
 * <state>`, a closed lot's are listed as its own, naming `lot close`. Never a branch holding work the base does not,
 * a dirty worktree, one a pending hand-over commits in, or one a mutation run that still runs (or died before
 * reporting) was started from; never a symbolic link (the sibling link
 * `.worktrees/core -> ../core` among them) nor a folder a link reaches. The pool entries (`_pool-*`) and the
 * trash (`_trash/`, a worktree in it included) are counted, never listed nor touched.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path'

import {
	cloneKeptOf,
	cloneKindOf,
	handoverWorkspaceOf,
	cloneMarkerOf,
	cloneOwnerOf,
	ownerLookupsOf,
	whyKeepClone,
} from '../cleanup/clone-decision.ts'
import { removableIgnored } from '../cleanup/removable-ignored.ts'
import { hiddenFlagKeepOf } from '../cleanup/throwaway-proof.ts'
import { errorTextOf } from '../error-reason.ts'
import { isLink, isPresent, realPathOf, realPathThroughAncestors } from '../file-system.ts'
import { findBaseBranchRef } from '../gate/gate-base.ts'
import { isAncestorCommit, readCommitOrNone, readGit, tryReadGit } from '../git.ts'
import { handoverLockPath } from '../handover/handover-lock.ts'
import {
	HOOK_TEMPORARY_FOLDER_PREFIX,
	REHEARSAL_FOLDER_PREFIX,
} from '../handover/handover.constants.ts'
import { handoverState } from '../handover/list-handovers.ts'
import { REHEARSAL_RUN_UNKNOWN } from '../handover/live-handover-run.constants.ts'
import { readHandoverFolder } from '../handover/read-handover-folder.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { isContainedIn } from '../landing/contained.ts'
import { DELETION_ROUTES } from '../landing/deletion-decision.constants.ts'
import { deletionOf, routeOf } from '../landing/deletion-decision.ts'
import { lostWorkText, noOwnCommitReason, readLostWork } from '../landing/lost-work.ts'
import { NOT_LANDED_TEXTS } from '../landing/lot-landing.constants.ts'
import { diedRunLine, runningLine } from '../mutation/pending-verdict.ts'
import { readRuns } from '../mutation/run-store.ts'
import { readPackageJson } from '../package-json.ts'
import { THROWAWAY_BRANCH_PATTERN, THROWAWAY_WORKTREE_PATTERN } from '../plan/plan.constants.ts'
import { isProcessAlive } from '../process-alive.ts'
import { formatDuration } from '../progress/format-duration.ts'
import { readScratchMarker } from '../scratch/read-scratch-marker.ts'
import { WORKSPACE_SCRATCH_FOLDER } from '../scratch/scratch.constants.ts'
import { shellQuote } from '../shell-quote.ts'
import { lotItemOf, readLotItems } from '../store/lot-items.ts'
import { gitFolderAbove } from '../store/store-folder.ts'
import { COMMIT_PLAN_FOLDER, WORKTREES_FOLDER } from '../workspace.constants.ts'
import { listWorktrees } from './add-worktree.ts'
import { checkNodeModules } from './check-node-modules.ts'
import { linkReaching } from './folder-links.ts'
import { readHygieneBaseline } from './hygiene.ts'
import { computeLockKey } from './lock-key.ts'
import {
	createPoolCache,
	listPoolEntries,
	readPackageLockText,
	readPoolCap,
} from './node-modules-pool.ts'
import { listProcessFolders, processWorkingIn, readProcesses } from './process-folders.ts'
import { isParked, spawnDetached, trashFolder } from './trash.ts'
import {
	IGNORED_FILES_SHOWN,
	NODE_MODULES_PROBLEMS_SHOWN,
	POOL_MISS_KEY_LENGTH,
	GONE_WORKTREE_HELD,
	PRUNE_AT_MOVE_TEXTS,
	PRUNE_HIDDEN_UNREAD_REASON,
	PRUNE_LINK_REASON,
	PRUNE_RUN_PREFIX,
	MINUTE_MS,
	POOL_ENTRY_PATTERN,
	POOL_FILE,
	POOL_LEFT_OVER_KEEP_REASONS,
	POOL_STALE_PARK_MINUTES,
	RECLAIM_ACTIVITY_FILES,
	RECLAIM_DAY_MS,
	RECLAIM_GONE,
	RECLAIM_KEEP_REASONS,
	REHEARSAL_CLONE_TEXTS,
	RECLAIM_SIZE_UNITS,
	RECLAIM_TRASH_REASONS,
	REHEARSAL_TRASH_FOLDER,
	SCRATCH_KEEP_REASONS,
	SCRATCH_PRUNE_AGE_MS,
	TRASH_FOLDER,
	TRASH_MOVE_NOTE,
	WORKTREE_LOCKED_FILE,
	WORKTREE_STATUS_ARGUMENTS,
} from './worktree.constants.ts'

import type { CloneKeep } from '../cleanup/clone-decision.types.ts'
import type { Keep } from '../cleanup/keep.types.ts'
import type { HandoverFolder, StoreEntry } from '../handover/handover.types.ts'
import type { RunEntry } from '../mutation/mutation.types.ts'
import type { LotItem, LotItems } from '../store/lot-items.types.ts'
import type {
	BackgroundSpawner,
	FolderLink,
	ItemAtMove,
	ItemAtMoveInput,
	ListedWorktree,
	PlannedRemoval,
	PlannedRemovalAtMove,
	ProcessFolder,
	PruneCloneReads,
	PruneHandover,
	PruneItem,
	PrunePlan,
	PrunePlanParams,
	ReclaimContext,
	ReclaimItem,
	ReclaimKeep,
	ReclaimOutcome,
	ReclaimPlan,
	ReclaimRepositoryRun,
	WorkspacePrunePlan,
} from './worktree.types.ts'
import type { Dirent } from 'node:fs'

export function planPrune(
	params: PrunePlanParams & {
		workspace: string
		/** Hand-over folders found under the workspace's `_commit-plan`. */
		handoverFolders: readonly string[]
		/**
		 * The plan taken again after `--yes`'s confirmation: each clone the first plan let go, with the folder of the lot
		 * that owned it then (`PruneItem.owner`), whose keep is read again on that folder. Default: none (the first plan).
		 */
		ownersAtPlan?: ReadonlyMap<string, string>
	},
): WorkspacePrunePlan {
	const scratchRoots = [
		...new Set([params.scratchRoot, params.formerScratchRoot ?? params.scratchRoot]),
	]
	// each hand-over's repository read once for the whole workspace, never once per repository
	const handovers = params.handoverFolders.flatMap(function read(folder): PruneHandover[] {
		const handover = readHandoverFolder(folder)
		if (typeof handover === 'string') return []
		return [{ handover, commonFolder: commonFolderOf(handover.lotsFile.repository) }]
	})
	const links = linkRootsOf({ workspace: params.workspace, scratchRoots }).flatMap((folder) =>
		findLinks(folder),
	)
	const worktreesFolder = join(params.workspace, WORKTREES_FOLDER)
	const listProcesses = params.listProcesses ?? listProcessFolders
	let processes: readonly ProcessFolder[] | string | undefined
	/** The processes, listed once for the whole plan and only when asked; a lister that throws reads as not known. */
	function processesOnce(): readonly ProcessFolder[] | string {
		processes ??= readProcesses(listProcesses)
		return processes
	}
	// each repository's store read once: its worktrees' and branches' lots, and the rehearsal clones' owners
	const lotItems = new Map(
		listMainCheckouts(params.workspace).map((repository) => [
			repository,
			readLotItems({ repository }),
		]),
	)
	const repositories = [...lotItems].map(([repository, items]) =>
		planRepository({
			repository,
			handovers,
			links,
			worktreesFolder,
			processes: processesOnce,
			lotItems: items,
		}),
	)
	const now = params.now ?? new Date()
	const clones = rehearsalClonesIn(scratchRoots)
	let owners: Pick<PruneCloneReads, 'owners' | 'markers'> | undefined
	/** The clones' markers and owner reads, read once for the whole plan and only when a clone is decided. */
	function ownersOnce(): Pick<PruneCloneReads, 'owners' | 'markers'> {
		owners ??= cloneOwnerReadsOf({ workspace: params.workspace, clones, read: lotItems })
		return owners
	}
	const rehearsals = clones.map((clone) =>
		planRehearsalClone({
			clone,
			worktreesFolder,
			reads: () => ({ processes: processesOnce(), links, ...ownersOnce() }),
			ownerAtPlan: params.ownersAtPlan?.get(clone),
			readStartTime: params.readStartTime,
		}),
	)
	// a rehearsal hook's temporary folder left in a rehearsal root (a killed rehearsal), judged by its scratch.json
	const hookFolders = scratchRoots
		.filter((scratchRoot) => scratchRoot !== params.scratchFolderRoot)
		.flatMap((scratchRoot) =>
			planScratchFolders({
				root: scratchRoot,
				trash: join(scratchRoot, REHEARSAL_TRASH_FOLDER),
				skipRehearsals: true,
				only: HOOK_TEMPORARY_FOLDER_PREFIX,
				links,
				processes: processesOnce,
				now,
			}),
		)
	const scratchFolderRoot = params.scratchFolderRoot
	const scratchFolders =
		scratchFolderRoot === undefined
			? []
			: planScratchFolders({
					root: scratchFolderRoot,
					trash: scratchTrashOf({ root: scratchFolderRoot, worktreesFolder }),
					// a rehearsal folder in a rehearsal root is judged as a rehearsal, never twice
					skipRehearsals: scratchRoots.includes(scratchFolderRoot),
					links,
					processes: processesOnce,
					now,
				})
	const scratch = [...rehearsals, ...hookFolders, ...scratchFolders]
	return {
		repositories,
		scratch,
		pool: countPoolEntries(worktreesFolder),
		poolLeftOver: planPoolLeftOvers({
			worktreesFolder,
			now,
			listProcesses: processesOnce,
		}),
		trash: countTrashed(worktreesFolder),
		scratchTrash: [
			...new Set([
				...scratchRoots,
				...(scratchFolderRoot === undefined ||
				scratchTrashOf({ root: scratchFolderRoot, worktreesFolder }) ===
					join(worktreesFolder, TRASH_FOLDER)
					? []
					: [scratchFolderRoot]),
			]),
		].flatMap(function scratchTrashCount(scratchRoot) {
			const folder = join(scratchRoot, REHEARSAL_TRASH_FOLDER)
			return isDirectory(folder) ? [{ folder, folders: readdirSync(folder).length }] : []
		}),
	}
}

/**
 * `worktree prune --reclaim`: every worktree of every repository of the workspace, decided and nothing moved. An idle
 * worktree (the invariant holds: not the main checkout, not locked, no open lot nor open hand-over names it, no process
 * works in it, no link reaches it, no git activity in its index, HEAD or reflog after `now` minus `olderThanDays`) has
 * its `node_modules` parked when its lock key is the main checkout's and it passes its check, else trashed, its code
 * never touched (a review throwaway too); every other worktree is kept with why.
 *
 * @intent free the node_modules of idle worktrees without ever touching one in use
 * @internal
 */
export function planReclaim(params: {
	workspace: string
	now: Date
	/** Git activity in the last `olderThanDays` days keeps a worktree. */
	olderThanDays: number
	/**
	 * Lists the processes and their working folders (the tests stand in for it), read once through `readProcesses`: a
	 * lister that throws reads as the processes not known, and each worktree that reaches the process rule is kept.
	 * Default: the system's.
	 */
	listProcesses?: () => ProcessFolder[] | string
	/** Where rehearsal clones are made: their links are read with the workspace's. Default: none. */
	scratchRoots?: readonly string[]
	/** `ReclaimContext.settled`: given, only these worktrees are planned. */
	settled?: ReadonlySet<string>
}): ReclaimPlan {
	const cutoff = new Date(params.now.getTime() - params.olderThanDays * RECLAIM_DAY_MS)
	const processes = readProcesses(params.listProcesses ?? listProcessFolders)
	const links = linkRootsOf({
		workspace: params.workspace,
		scratchRoots: params.scratchRoots ?? [],
	}).flatMap((folder) => findLinks(folder))
	const { settled } = params
	const items = listMainCheckouts(params.workspace).flatMap(function planOf(repository) {
		const context = {
			...readReclaimContext({
				repository,
				workspace: params.workspace,
				cutoff,
				processes,
				links,
			}),
			settled,
		}
		const worktrees = context.listed
			.slice(1)
			.filter((listed) => !isParked({ path: listed.path, main: repository }))
			.filter((listed) => settled === undefined || isSettled({ worktree: listed.path, settled }))
			.map((listed) => decideReclaim({ listed, context }))
		return [mainCheckoutItem(repository), ...worktrees]
	})
	return { cutoff, items }
}

/**
 * Carries out a reclaim plan: every keep rule checked again just before each move (a worktree locked, active, named
 * or worked in since the plan is kept, its line says why), then each `park` through the pool cache, each `trash`
 * through the trash; what is gone since the plan (another
 * reclaim) is a line, and a move that throws (a folder moved under it by another park or take) a refused line, never
 * a throw: the next items still run. A process list that cannot be read keeps each planned move (the processes not
 * known). The workspace-wide facts (the processes, the links, each repository's worktree
 * list, store, hand-over registry, runs and pool cap) are read once per execution, at its first move, and kept up to
 * date in memory as items move; the facts of one worktree (gone, locked, git activity, a hand-over running in it) are
 * read again just before its move. A process that starts working in a worktree after the execution read the
 * processes is not seen: the window between that read and the move is known and accepted.
 *
 * @intent move only what the plan decided, and survive a concurrent reclaim
 * @internal
 */
export function executeReclaim(params: {
	plan: ReclaimPlan
	workspace: string
	now: Date
	/** Starts the background removals of the trash; default: `spawnDetached`. */
	spawner?: BackgroundSpawner
	/**
	 * Lists the processes for the keep rules checked again before each move, once per execution, through
	 * `readProcesses`: a lister that throws reads as the processes not known, and each planned move is kept. Default:
	 * the system's.
	 */
	listProcesses?: () => ProcessFolder[] | string
	/** Where rehearsal clones are made: their links are read with the workspace's. Default: none. */
	scratchRoots?: readonly string[]
	/** `ReclaimContext.settled`, the one the plan was made with. */
	settled?: ReadonlySet<string>
}): ReclaimOutcome[] {
	const { workspace } = params
	const spawner = params.spawner ?? spawnDetached
	let shared: { processes: readonly ProcessFolder[] | string; links: FolderLink[] } | undefined
	const runs = new Map<string, ReclaimRepositoryRun>()
	/** The repository's facts of this execution: read at its first move, then as the moves left them. */
	function runOf(repository: string): ReclaimRepositoryRun {
		shared ??= {
			processes: readProcesses(params.listProcesses ?? listProcessFolders),
			links: linkRootsOf({ workspace, scratchRoots: params.scratchRoots ?? [] }).flatMap((folder) =>
				findLinks(folder),
			),
		}
		const run = runs.get(repository) ?? {
			context: {
				...readReclaimContext({ repository, workspace, cutoff: params.plan.cutoff, ...shared }),
				settled: params.settled,
			},
			cap: undefined,
		}
		runs.set(repository, run)
		return run
	}
	return params.plan.items.map(function carryOut(item): ReclaimOutcome {
		if (item.action === 'keep')
			return {
				worktree: item.worktree,
				line: reclaimItemLine({ item, workspace }),
				moved: false,
				...(item.processesNotKnown && { processesNotKnown: true }),
			}
		const run = runOf(item.repository)
		if (item.action === 'park') run.cap ??= readPoolCap({ repository: item.repository })
		const moved = moveReclaimItem({
			item,
			context: run.context,
			cap: run.cap,
			now: params.now,
			spawner,
		})
		run.context = moved.context
		return moved.outcome
	})
}

/** The repositories of the workspace: its folders (not links) that are a main checkout, in directory order. */
export function listMainCheckouts(workspace: string): string[] {
	return readdirSync(workspace, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && isMainCheckout(join(workspace, entry.name)))
		.map((entry) => join(workspace, entry.name))
}

/**
 * The folders whose links (one level, never followed) may reach a worktree or a folder of the workspace: the
 * workspace, its `.worktrees/` and `_commit-plan/`, and the scratch roots.
 */
export function linkRootsOf(params: {
	workspace: string
	scratchRoots: readonly string[]
}): string[] {
	return [
		params.workspace,
		join(params.workspace, WORKTREES_FOLDER),
		join(params.workspace, COMMIT_PLAN_FOLDER),
		...params.scratchRoots,
	]
}

/**
 * The `_pool-*` folders without a `pool.json` (never taken nor evicted), each an item: a park that never finished
 * (unwritten for `POOL_STALE_PARK_MINUTES`, no process in it) goes to the trash, its command named; one written lately
 * (a park in progress) or worked in by a process is kept with why. The processes are listed only when a folder is old
 * enough to go.
 */
function planPoolLeftOvers(params: {
	worktreesFolder: string
	now: Date
	listProcesses: () => readonly ProcessFolder[] | string
}): PruneItem[] {
	const { worktreesFolder } = params
	if (!isDirectory(worktreesFolder)) return []
	let processes: readonly ProcessFolder[] | string | undefined
	return readdirSync(worktreesFolder)
		.filter((name) => POOL_ENTRY_PATTERN.test(name))
		.sort()
		.map((name) => join(worktreesFolder, name))
		.filter((folder) => !existsSync(join(folder, POOL_FILE)))
		.map(function planOf(folder): PruneItem {
			const item = { kind: 'pool left-over' as const, name: folder }
			const inProgress = whyParkInProgress({ folder, now: params.now })
			if (inProgress !== undefined) return { ...item, ...inProgress }
			processes ??= params.listProcesses()
			// the reclaim's rule: a process working in it, or the processes not known, keeps it
			const working = whyKeepByProcess({ worktree: folder, processes })
			if (working !== undefined) return { ...item, ...working }
			return {
				...item,
				command: trashMoveCommand({ folder, trash: join(worktreesFolder, TRASH_FOLDER) }),
			}
		})
}

/** The folder was written under `POOL_STALE_PARK_MINUTES` ago (a park may be writing it): why; undefined when older. */
function whyParkInProgress(params: { folder: string; now: Date }): Keep | undefined {
	let written: Date
	try {
		written = statSync(params.folder).mtime
	} catch {
		// gone meanwhile: a park or a take finished with it
		return { kept: POOL_LEFT_OVER_KEEP_REASONS.finished, keepKind: 'gone' }
	}
	if (params.now.getTime() - written.getTime() >= POOL_STALE_PARK_MINUTES * MINUTE_MS)
		return undefined
	const kept = POOL_LEFT_OVER_KEEP_REASONS.inProgress
		.replace('{at}', written.toISOString())
		.replace('{minutes}', String(POOL_STALE_PARK_MINUTES))
	return { kept, keepKind: 'inUse' }
}

/** The command that unregisters every worktree of `repository` whose folder is gone, with its absolute `cd`. */
function worktreePruneCommand(repository: string): string {
	return `cd ${shellQuote(repository)} && git worktree prune`
}

/**
 * Whether a planned removal is still there: its folder (a link counts; an lstat that fails reads as gone), or its
 * branch's `refs/heads/<branch>` in its repository (a read that fails counts as there).
 *
 * @intent tell an item gone since the plan from one still there but no longer offered
 * @internal
 */
export function isPlannedRemovalPresent(removal: PlannedRemoval): boolean {
	const { item, repository } = removal
	if (item.kind !== 'branch' || repository === undefined) return isPresent(item.name)
	const ref = `refs/heads/${item.name}`
	const listed = tryReadGit({
		root: repository,
		args: ['for-each-ref', '--format=%(refname)', ref],
	})
	return listed === undefined || listed.split('\n').includes(ref)
}

/**
 * The planned removals of a `--yes` run decided again on the plan taken after the confirmation (`fresh`), in their
 * order: the worktrees first, so a planned branch whose worktree stays is kept with it. Each removal carries its
 * presence, read after the confirmation.
 *
 * @intent move nothing on a decision older than the confirmation
 * @internal
 */
export function decideRemovalsAtMove(params: {
	removals: readonly PlannedRemovalAtMove[]
	fresh: WorkspacePrunePlan
}): ItemAtMove[] {
	const { removals, fresh } = params
	const plannedGoneWorktrees = groupByRepository({
		removals: removals.filter(
			(removal) =>
				removal.item.kind === 'worktree' &&
				removal.repository !== undefined &&
				removal.item.command === worktreePruneCommand(removal.repository),
		),
		valueOf: (removal) => removal.item.name,
	})
	const noneStayed: ReadonlyMap<string, ReadonlySet<string>> = new Map()
	const worktreesAtMove = removals.map((removal) =>
		removal.item.kind === 'worktree'
			? itemAtMove({
					removal,
					fresh,
					stayedWorktreeBranches: noneStayed,
					plannedGoneWorktrees,
				})
			: undefined,
	)
	// neither go nor gone: kept now, not offered now, removed another way, would also unregister
	const stayedWorktreeBranches = groupByRepository({
		removals: removals.filter((removal, index) => worktreesAtMove[index]?.outcome === 'kept'),
		valueOf: (removal) => removal.item.branch,
	})
	return removals.map(
		(removal, index) =>
			worktreesAtMove[index] ??
			itemAtMove({
				removal,
				fresh,
				stayedWorktreeBranches,
				plannedGoneWorktrees,
			}),
	)
}

/** Removals grouped by their repository, each to the value `valueOf` reads (none read: left out). */
function groupByRepository(params: {
	removals: readonly PlannedRemoval[]
	valueOf: (removal: PlannedRemoval) => string | undefined
}): ReadonlyMap<string, ReadonlySet<string>> {
	const grouped = new Map<string, Set<string>>()
	for (const removal of params.removals) {
		const value = params.valueOf(removal)
		if (removal.repository === undefined || value === undefined) continue
		grouped.set(removal.repository, new Set([...(grouped.get(removal.repository) ?? []), value]))
	}
	return grouped
}

/**
 * A planned removal decided again after the confirmation, by the plan's own rules (`fresh`, the plan taken again):
 * kept now (why, as the plan prints it); absent from the plan, gone (not present) or not offered now; offered by
 * another command (removed another way now); a `git worktree prune` that would now unregister a worktree no plan
 * confirmed; a branch whose planned worktree stays; else it goes with its command. An item only `fresh` offers is never
 * asked here: no confirmation covers it.
 *
 * @intent move an item only when the plan taken after the confirmation removes it the same way
 */
function itemAtMove(params: ItemAtMoveInput): ItemAtMove {
	const { removal } = params
	const { item, repository } = removal
	const { name } = item
	const freshItem = freshItemsOf({ fresh: params.fresh, repository, kind: item.kind }).find(
		(candidate) => candidate.name === name,
	)
	if (freshItem?.kept !== undefined)
		return keptLine({ template: PRUNE_AT_MOVE_TEXTS.kept, values: { name, why: freshItem.kept } })
	if (freshItem?.command === undefined)
		return removal.present
			? keptLine({ template: PRUNE_AT_MOVE_TEXTS.notOffered, values: { name } })
			: {
					outcome: 'gone',
					line: fillMessage({ template: PRUNE_AT_MOVE_TEXTS.gone, values: { name } }),
				}
	if (freshItem.command !== item.command)
		return keptLine({
			template: PRUNE_AT_MOVE_TEXTS.anotherWay,
			values: { name, command: freshItem.command },
		})
	const plannedGone =
		repository === undefined ? undefined : params.plannedGoneWorktrees.get(repository)
	if (item.kind === 'worktree' && plannedGone?.has(name)) {
		const alsoUnregistered = freshItemsOf({ fresh: params.fresh, repository, kind: 'worktree' })
			.filter((candidate) => candidate.command === item.command && !plannedGone.has(candidate.name))
			.map((candidate) => candidate.name)
		if (alsoUnregistered.length > 0)
			return keptLine({
				template: PRUNE_AT_MOVE_TEXTS.wouldUnregister,
				values: { name, worktrees: alsoUnregistered.join(', ') },
			})
	}
	if (
		item.kind === 'branch' &&
		repository !== undefined &&
		params.stayedWorktreeBranches.get(repository)?.has(name)
	)
		return keptLine({ template: PRUNE_AT_MOVE_TEXTS.worktreeStays, values: { name } })
	return { outcome: 'go', command: freshItem.command }
}

/** A planned removal kept at the move: its line, `template` filled. */
function keptLine(params: { template: string; values: Record<string, string> }): ItemAtMove {
	return { outcome: 'kept', line: fillMessage(params) }
}

/**
 * The fresh plan's items an item of `kind` is looked up among: a worktree's, branch's or hand-over folder's in its own
 * repository (branch names repeat across repositories); a clone's or scratch folder's among the scratch items, a pool
 * left-over's among the left-overs (absolute paths).
 */
function freshItemsOf(params: {
	fresh: WorkspacePrunePlan
	repository: string | undefined
	kind: PruneItem['kind']
}): PruneItem[] {
	const { fresh, kind } = params
	if (kind === 'pool left-over') return fresh.poolLeftOver
	if (kind === 'rehearsal clone' || kind === 'scratch folder')
		return fresh.scratch.filter((item) => item.kind === kind)
	return (
		fresh.repositories.find((plan) => plan.repository === params.repository)?.items ?? []
	).filter((item) => item.kind === kind)
}

/**
 * A folder `prune --yes` removes (a committed hand-over, a finished rehearsal clone, a pool left-over) moved into the
 * trash, its background removal started there: the line to print, where it went or why it stayed (a move that cannot
 * be made - another file system, a trash that is no folder - leaves it in place, nothing deleted).
 *
 * @intent never delete in place what prune shows as a move into the trash
 * @internal
 */
export function trashPrunedFolder(params: {
	folder: string
	worktreesFolder: string
	now: Date
	spawner: BackgroundSpawner
	/** The trash's folder name in `worktreesFolder`; default `_trash`. */
	trashName?: string
}): string {
	const { folder } = params
	try {
		const { trashed } = trashFolder(params)
		return `✓ ${folder} sent to the trash: ${trashed}`
	} catch (error) {
		return `✗ ${folder}: ${(error as Error).message}`
	}
}

/**
 * What `prune` shows for a folder `--yes` moves into `trash` (the workspace's `.worktrees/_trash`, or a scratch root's
 * `dialecte-trash`): the move a person could run, never a removal, and a note that the removal follows.
 */
function trashMoveCommand(params: { folder: string; trash: string }): string {
	const { trash } = params
	return `mkdir -p ${shellQuote(trash)} && mv ${shellQuote(params.folder)} ${shellQuote(`${trash}/`)}${TRASH_MOVE_NOTE}`
}

/** The pool entries of each repository, in name order of the repositories. */
function countPoolEntries(worktreesFolder: string): { repository: string; entries: number }[] {
	const counts = new Map<string, number>()
	for (const entry of listPoolEntries(worktreesFolder))
		counts.set(entry.file.repository, (counts.get(entry.file.repository) ?? 0) + 1)
	return [...counts]
		.sort(([left], [right]) => left.localeCompare(right))
		.map(([repository, entries]) => ({ repository, entries }))
}

/** How many folders wait in `.worktrees/_trash/`. */
function countTrashed(worktreesFolder: string): number {
	const trash = join(worktreesFolder, TRASH_FOLDER)
	return isDirectory(trash) ? readdirSync(trash).length : 0
}

/**
 * Why a run of the repository keeps `folder`: one still running, or one that died before reporting, was
 * started from it; undefined when none was.
 */
export function mutationRunKeeping(params: {
	runs: readonly RunEntry[]
	folder: string
}): string | undefined {
	const folder = realpathSync(params.folder)
	const owned = params.runs.find((run) => realpathSync(run.worktree) === folder)
	if (!owned) return undefined
	return `${PRUNE_RUN_PREFIX}${owned.state === 'running' ? runningLine(owned) : diedRunLine(owned)}`
}

/** The runs of the repository that still run, or died before reporting, whose worktree is on disk. */
export function readOwnedRuns(repository: string): RunEntry[] {
	return readRuns({ root: repository }).filter(
		(run) => (run.state === 'running' || run.state === 'died') && existsSync(run.worktree),
	)
}

function planRepository(params: {
	repository: string
	handovers: readonly PruneHandover[]
	/** The links found around the workspace: what they reach is kept. */
	links: readonly FolderLink[]
	/** The workspace's worktrees folder, whose trash a removed hand-over folder goes to. */
	worktreesFolder: string
	/** The processes and their working folders, or why they are not known; listed when first asked. */
	processes: () => readonly ProcessFolder[] | string
	/** What the repository's store lots hold (`readLotItems`), read once. */
	lotItems: LotItems
}): PrunePlan {
	const { repository } = params
	const found = findBaseBranchRef({ root: repository, packageJson: readPackageJson(repository) })
	if ('refusal' in found) return { repository, items: [], skipped: found.refusal }
	const baseBranch = found.branch
	// merged work is compared with the base where it is newest (`findBaseRef`): origin's once the queue lands there
	const baseRef = found.ref
	const cd = `cd ${shellQuote(repository)} &&`
	const commonFolder = commonFolderOf(repository)
	// each hand-over's state read once (it has one repository): three places of the plan ask it
	const mine = params.handovers
		.filter((entry) => entry.commonFolder !== undefined && entry.commonFolder === commonFolder)
		.map((entry) => ({ ...entry.handover, state: handoverStateOf(entry.handover) }))
	const pendingWorktrees = new Set(
		mine
			.filter((handover) => !['committed', 'repository missing'].includes(handover.state))
			.map((handover) => realpathSync(handover.lotsFile.repository)),
	)
	const pendingBranches = new Set(
		mine
			.filter((handover) => handover.state !== 'committed')
			.map((handover) => handover.lotsFile.branch),
	)

	const items: PruneItem[] = []
	// the branch the main checkout is on stays, merged or not
	const checkedOut = readGit({
		root: repository,
		args: ['rev-parse', '--abbrev-ref', 'HEAD'],
	}).trim()
	const keptBranches = new Set<string>([baseBranch, checkedOut])
	// a run that still runs, or died before reporting, needs the worktree it was started from
	const ownedRuns = readOwnedRuns(repository)
	const worktrees = listWorktrees(repository)
		.slice(1)
		.map((worktree) => ({
			...worktree,
			name: spellUnder({ path: worktree.path, folder: dirname(repository) }),
		}))
		.filter(function listed(worktree) {
			if (!isParked({ path: worktree.path, main: repository })) return true
			// in the trash (or the pool): its background removal frees its branch; until then git refuses to delete it
			if (worktree.branch) keptBranches.add(worktree.branch)
			return false
		})
	// `git worktree prune` unregisters every worktree whose folder holds no checkout: a link's too, when
	// what it points to holds no `.git`
	const linkedWorktrees = worktrees
		.map((worktree) => worktree.name)
		.filter((name) => isLink(name) && !existsSync(join(name, '.git')))
	// the lots' items, held ones first: the store read once for the repository, no landing read
	const { lotItems } = params
	for (const worktree of worktrees) {
		const { name } = worktree
		const keptFirst = throwawayLotItemOf({
			items: lotItems,
			worktree: name,
			branch: worktree.branch,
		})?.reason
		if (keptFirst) {
			if (worktree.branch) keptBranches.add(worktree.branch)
			items.push({
				kind: 'worktree',
				name,
				...(worktree.branch !== undefined && { branch: worktree.branch }),
				kept: worktree.branch ? `${worktree.branch}: ${keptFirst}` : keptFirst,
				keepKind: 'lot',
			})
			continue
		}
		if (isLink(name)) {
			if (worktree.branch) keptBranches.add(worktree.branch)
			items.push({
				kind: 'worktree',
				name,
				...(worktree.branch !== undefined && { branch: worktree.branch }),
				kept: PRUNE_LINK_REASON,
				keepKind: 'link',
			})
			continue
		}
		if (!worktree.branch) {
			items.push({ kind: 'worktree', name, kept: 'detached HEAD', keepKind: 'branch' })
			continue
		}
		// a folder gone: `git worktree prune` deletes its HEAD reflog, so what only that reflog holds keeps it
		const keep = !existsSync(name)
			? lostWorkKeeping({ repository, worktree: worktree.path })
			: whyKeepWorktree({
					repository,
					worktree: name,
					branch: worktree.branch,
					baseBranch,
					baseRef,
					pending: pendingWorktrees.has(realpathSync(name)),
					links: params.links,
					ownedRuns,
					processes: params.processes,
				})
		const { branch } = worktree
		if (keep) {
			keptBranches.add(branch)
			items.push({
				kind: 'worktree',
				name,
				branch,
				kept: `${branch}: ${keep.kept}`,
				keepKind: keep.keepKind,
			})
		} else if (!existsSync(name) && linkedWorktrees.length > 0) {
			keptBranches.add(branch)
			items.push({
				kind: 'worktree',
				name,
				branch,
				kept: `${worktree.branch}: deleted from disk; pruning it would also unregister the worktree at the link ${linkedWorktrees.join(', ')}`,
				keepKind: 'link',
			})
		} else
			items.push({
				kind: 'worktree',
				name,
				branch,
				command: existsSync(name)
					? `${cd} git worktree remove ${shellQuote(name)}`
					: worktreePruneCommand(repository),
			})
	}
	items.splice(0, items.length, ...holdGonePrunes({ items, repository }))

	for (const branch of readGit({
		root: repository,
		args: ['for-each-ref', '--format=%(refname:short)', 'refs/heads'],
	})
		.split('\n')
		.filter(Boolean)) {
		if (keptBranches.has(branch)) continue
		// git branch -d deletes only a branch its base holds: any other is never offered
		if (
			!isAncestorCommit({ root: repository, ancestor: `refs/heads/${branch}`, descendant: baseRef })
		)
			continue
		if (pendingBranches.has(branch)) {
			items.push({
				kind: 'branch',
				name: branch,
				kept: 'a hand-over is pending on it',
				keepKind: 'handover',
			})
			continue
		}
		// a store lot's branch, or a review throwaway's, is the lot's own: never removed here
		const ownedByLot = throwawayLotItemOf({ items: lotItems, worktree: undefined, branch })?.reason
		if (ownedByLot) {
			items.push({ kind: 'branch', name: branch, kept: ownedByLot, keepKind: 'lot' })
			continue
		}
		// its reflog may still reach work nothing else holds (reset onto a newer base after commits of its own)
		const read = readLostWork({
			root: repository,
			removes: { worktrees: [], branches: [branch] },
			landedTips: [],
		})
		// no lot, no landing: only a holder keeps a commit of the branch
		const deletion = deletionOf({
			loss: read,
			landed: { landed: [] },
			routes: {
				again: DELETION_ROUTES.worktreePrune,
				anyway: routeOf({
					template: DELETION_ROUTES.deleteBranch,
					values: { main: repository, branch },
				}),
			},
		})
		if ('unread' in deletion) {
			items.push({ kind: 'branch', name: branch, kept: deletion.unread, keepKind: 'unread' })
			continue
		}
		if ('lost' in deletion) {
			const kept = lostWorkText(deletion.lost)
			items.push({ kind: 'branch', name: branch, kept, keepKind: 'lostWork' })
			continue
		}
		const keptByReflog = noOwnCommitReason({ root: repository, branch, baselineHead: undefined })
		if (keptByReflog) {
			items.push({ kind: 'branch', name: branch, kept: keptByReflog, keepKind: 'branch' })
			continue
		}
		items.push({
			kind: 'branch',
			name: branch,
			command: `${cd} git branch -d ${shellQuote(branch)}`,
		})
	}

	for (const handover of mine) {
		if (handover.state !== 'committed') continue
		const { folder } = handover
		if (isReachedThroughLink({ path: folder, root: dirname(repository) })) {
			items.push({ kind: 'hand-over', name: folder, kept: PRUNE_LINK_REASON, keepKind: 'link' })
			continue
		}
		if (!isRemovableHandoverFolder(folder)) continue
		const reachedBy = linkReaching({ folder, links: params.links })
		// last: the processes are listed only for a folder every other rule lets go
		const keep: Keep | undefined = reachedBy
			? { kept: `the link ${reachedBy} points to it`, keepKind: 'link' }
			: whyKeepByProcess({ worktree: folder, processes: params.processes() })
		items.push(
			keep !== undefined
				? { kind: 'hand-over', name: folder, ...keep }
				: {
						kind: 'hand-over',
						name: folder,
						command: trashMoveCommand({
							folder,
							trash: join(params.worktreesFolder, TRASH_FOLDER),
						}),
					},
		)
	}
	return { repository, baseBranch, items }
}

/** The symbolic links directly in `folder`, each with the real path it reaches (a dangling one left out). */
export function findLinks(folder: string): FolderLink[] {
	if (!existsSync(folder)) return []
	return readdirSync(folder, { withFileTypes: true })
		.filter((entry) => entry.isSymbolicLink())
		.flatMap(function reach(entry): FolderLink[] {
			const link = join(folder, entry.name)
			try {
				// spelled as on disk, as `realPathOf` spells the folders it is compared with; a dangling link throws
				return [{ link, target: realpathSync.native(link) }]
			} catch {
				return []
			}
		})
}

/**
 * The path, or a folder on its way down from `root` (the workspace), is a symbolic link: removing it would
 * remove what a link points to. Only the path itself is looked at when it is not under `root`.
 */
function isReachedThroughLink(params: { path: string; root: string }): boolean {
	const fromRoot = relative(params.root, params.path)
	if (
		fromRoot === '' ||
		fromRoot === '..' ||
		fromRoot.startsWith(`..${sep}`) ||
		isAbsolute(fromRoot)
	)
		return isLink(params.path)
	for (
		let folder = params.path;
		folder !== params.root && folder !== dirname(folder);
		folder = dirname(folder)
	)
		if (isLink(folder)) return true
	return false
}

/** A folder of its own: not `_commit-plan` itself, nor one holding other folders (more hand-overs, notes). */
function isRemovableHandoverFolder(folder: string): boolean {
	if (basename(folder) === COMMIT_PLAN_FOLDER) return false
	return !readdirSync(folder, { withFileTypes: true }).some((entry) => entry.isDirectory())
}

/** A repository's main checkout: a `.git` folder holding a HEAD (a linked worktree has a `.git` file). */
function isMainCheckout(folder: string): boolean {
	const gitFolder = join(folder, '.git')
	return (
		existsSync(gitFolder) &&
		statSync(gitFolder).isDirectory() &&
		existsSync(join(gitFolder, 'HEAD'))
	)
}

/**
 * The rehearsal folders of the scratch roots (a clone of an earlier cli, or a folder holding this cli's clone), each
 * root in name order.
 */
function rehearsalClonesIn(scratchRoots: readonly string[]): string[] {
	return scratchRoots.flatMap(function rehearsalsIn(scratchRoot) {
		if (!existsSync(scratchRoot)) return []
		return readdirSync(scratchRoot)
			.filter((name) => name.startsWith(REHEARSAL_FOLDER_PREFIX))
			.sort()
			.map((name) => join(scratchRoot, name))
	})
}

/**
 * A rehearsal clone decided by the shared clone decision (`cloneOwnerOf`, `whyKeepClone`): it goes when no rule keeps
 * it, its owner's folder named on the item for `--yes`; else it is kept with why. Its marker is in the clone's git
 * folder: the entry itself (an earlier cli's clone) or the clone inside it (a rehearsal folder, which goes whole).
 */
function planRehearsalClone(params: {
	clone: string
	worktreesFolder: string
	/** The processes, the links and the owner reads, read once for the plan when first asked. */
	reads: () => PruneCloneReads
	/** The plan taken again after the confirmation: the folder of the lot that owned the clone at the first plan. */
	ownerAtPlan: string | undefined
	readStartTime: ((pid: number) => string | undefined) | undefined
}): PruneItem {
	const { clone } = params
	const decided = decideRehearsalClone({
		clone,
		reads: params.reads,
		ownerAtPlan: params.ownerAtPlan,
		readStartTime: params.readStartTime,
	})
	if ('kept' in decided) return { kind: 'rehearsal clone', name: clone, ...decided }
	return {
		kind: 'rehearsal clone',
		name: clone,
		// the workspace's trash for its own scratch root, else the root's own: a move never crosses file systems
		command: trashMoveCommand({
			folder: clone,
			trash: scratchTrashOf({ root: dirname(clone), worktreesFolder: params.worktreesFolder }),
		}),
		...(decided.owner !== undefined && { owner: decided.owner }),
	}
}

/**
 * One clone decided: kept with prune's text, or let go with the folder of the lot that owns it. The owner's keep is the
 * one read with it, or, given `ownerAtPlan`, the one read again on that folder now.
 */
function decideRehearsalClone(params: {
	clone: string
	reads: () => PruneCloneReads
	ownerAtPlan: string | undefined
	readStartTime: ((pid: number) => string | undefined) | undefined
}): Keep | { owner: string | undefined } {
	const { clone } = params
	const reads = params.reads()
	const owner = cloneOwnerOf({
		clone,
		lookups: reads.owners,
		marker: reads.markers.get(clone) ?? cloneMarkerOf(clone),
	})
	const known = owner !== undefined && 'lot' in owner ? owner : undefined
	const keep = whyKeepClone({
		clone,
		owner,
		kept: cloneKeptOf({ owner, ownerAtPlan: params.ownerAtPlan }),
		processes: reads.processes,
		links: reads.links,
		readStartTime: params.readStartTime,
	})
	if (keep !== undefined)
		return { kept: pruneCloneText({ keep, clone }), keepKind: cloneKindOf(keep) }
	return { owner: known?.lotFolder }
}

/** Prune's text of a clone decision's keep. */
function pruneCloneText(params: { keep: CloneKeep; clone: string }): string {
	const { keep } = params
	switch (keep.tag) {
		case 'link':
			return keep.link === params.clone
				? PRUNE_LINK_REASON
				: fillMessage({ template: REHEARSAL_CLONE_TEXTS.link, values: { link: keep.link } })
		case 'unreadable':
			return fillMessage({
				template: REHEARSAL_CLONE_TEXTS.unreadable,
				values: { reason: keep.reason },
			})
		case 'kept':
			return keep.kept
		case 'processesUnknown':
			return keep.why
		case 'alive':
			return fillMessage({
				template: REHEARSAL_CLONE_TEXTS.running,
				values: { pid: String(keep.pid) },
			})
		case 'process':
			return fillMessage({
				template: REHEARSAL_CLONE_TEXTS.process,
				values: { pid: String(keep.pid) },
			})
		case 'unknown':
			// a running pid whose start time cannot be compared still runs; no marker at all reads as prune always said
			if (keep.pid !== undefined)
				return fillMessage({
					template: REHEARSAL_CLONE_TEXTS.running,
					values: { pid: String(keep.pid) },
				})
			return keep.why === REHEARSAL_RUN_UNKNOWN.noMarker ? REHEARSAL_CLONE_TEXTS.noMarker : keep.why
	}
}

/**
 * The clones' markers (each read once; a clone that is a link names none, never read through) and their owner reads,
 * indexed once: the lots and the registry entries of every main checkout of the workspace, and of the main checkouts
 * of each workspace a marker names a `_commit-plan` hand-over in (scratch roots are machine-wide), each workspace
 * listed once; a store already read (`read`) is not read again. Files only.
 */
function cloneOwnerReadsOf(params: {
	workspace: string
	clones: readonly string[]
	read: ReadonlyMap<string, LotItems>
}): Pick<PruneCloneReads, 'owners' | 'markers'> {
	const markers = new Map(params.clones.map((clone) => [clone, cloneMarkerOf(clone)]))
	const workspaces = new Set(
		[...markers.values()].flatMap((marker) => {
			const workspace =
				'handover' in marker ? handoverWorkspaceOf({ handover: marker.handover }) : undefined
			return workspace === undefined ? [] : [realPathOf(workspace)]
		}),
	)
	// one repository spelled two ways (the workspace through a link, a marker's real path) is read once
	const byRealPath = new Map<string, string>()
	for (const main of [
		...listMainCheckouts(params.workspace),
		...[...workspaces].flatMap(function mainsOf(workspace) {
			try {
				return listMainCheckouts(workspace)
			} catch {
				// a workspace gone or not readable: its lots are read on the spot when a marker names one
				return []
			}
		}),
	])
		if (!byRealPath.has(realPathOf(main))) byRealPath.set(realPathOf(main), main)
	const items = [...byRealPath.values()].map(
		(main) => params.read.get(main) ?? readLotItems({ repository: main }),
	)
	return {
		markers,
		owners: ownerLookupsOf({
			lots: items.flatMap((one) => one.lots),
			entries: items.flatMap((one) => one.entries),
		}),
	}
}

/**
 * The trash a folder of the scratch root `root` goes to: the workspace's `.worktrees/_trash` when the root is the
 * workspace's `.worktrees/_scratch` (the same volume), else the root's own `dialecte-trash` (a move never crosses file
 * systems).
 */
export function scratchTrashOf(params: { root: string; worktreesFolder: string }): string {
	// one folder spelled two ways (a temporary folder through its link) is still the workspace's own scratch root
	return realPathThroughAncestors(params.root) ===
		realPathThroughAncestors(join(params.worktreesFolder, WORKSPACE_SCRATCH_FOLDER))
		? join(params.worktreesFolder, TRASH_FOLDER)
		: join(params.root, REHEARSAL_TRASH_FOLDER)
}

/**
 * The folders of the scratch root, each judged by its `scratch.json`: one whose process is gone and that is older
 * than a day goes to `trash`; one whose process runs, a younger one, one with no marker or that a link reaches is kept
 * with why. The root's own trash and, when `skipRehearsals`, the rehearsal folders (judged as rehearsals) are left
 * out.
 *
 * @intent never trash a scratch folder a live process may still use
 */
function planScratchFolders(params: {
	root: string
	trash: string
	skipRehearsals: boolean
	/** Only the folders named with this prefix; default every folder. */
	only?: string
	links: readonly FolderLink[]
	/** The processes and their working folders, or why they are not known; listed when first asked. */
	processes: () => readonly ProcessFolder[] | string
	now: Date
}): PruneItem[] {
	const { root } = params
	if (!isDirectory(root)) return []
	return readdirSync(root, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
		.map((entry) => entry.name)
		.filter((name) => join(root, name) !== params.trash && name !== REHEARSAL_TRASH_FOLDER)
		.filter((name) => !(params.skipRehearsals && name.startsWith(REHEARSAL_FOLDER_PREFIX)))
		.filter((name) => params.only === undefined || name.startsWith(params.only))
		.sort()
		.map(function planScratchFolder(name): PruneItem {
			const folder = join(root, name)
			const keep = whyKeepScratchFolder({
				folder,
				links: params.links,
				processes: params.processes,
				now: params.now,
			})
			return keep === undefined
				? {
						kind: 'scratch folder',
						name: folder,
						command: trashMoveCommand({ folder, trash: params.trash }),
					}
				: { kind: 'scratch folder', name: folder, ...keep }
		})
}

/**
 * Why a folder of the scratch root stays; undefined when it goes. The processes are asked last: a process working in
 * it, or the processes not known, keeps it.
 */
function whyKeepScratchFolder(params: {
	folder: string
	links: readonly FolderLink[]
	processes: () => readonly ProcessFolder[] | string
	now: Date
}): Keep | undefined {
	const { folder } = params
	if (isLink(folder)) return { kept: PRUNE_LINK_REASON, keepKind: 'link' }
	const marker = readScratchMarker(folder)
	if (marker === undefined) return { kept: SCRATCH_KEEP_REASONS.noMarker, keepKind: 'unread' }
	if (isProcessAlive(marker.pid)) {
		const kept = SCRATCH_KEEP_REASONS.live.replace('{pid}', String(marker.pid))
		return { kept, keepKind: 'inUse' }
	}
	const age = params.now.getTime() - Date.parse(marker.startedAt)
	if (!(age >= SCRATCH_PRUNE_AGE_MS)) {
		const kept = SCRATCH_KEEP_REASONS.young.replace('{age}', () => formatDuration(Math.max(age, 0)))
		return { kept, keepKind: 'recent' }
	}
	const reachedBy = linkReaching({ folder, links: params.links })
	if (reachedBy) return { kept: `the link ${reachedBy} points to it`, keepKind: 'link' }
	return whyKeepByProcess({ worktree: folder, processes: params.processes() })
}

function isDirectory(path: string): boolean {
	try {
		return statSync(path).isDirectory()
	} catch {
		return false
	}
}

/** Why a worktree stays, or undefined when it may go. */
function whyKeepWorktree(params: {
	repository: string
	worktree: string
	branch: string
	baseBranch: string
	/** The ref merged work is compared with (`findBaseRef`). */
	baseRef: string
	pending: boolean
	links: readonly FolderLink[]
	/** The repository's runs that still run or died before reporting: the worktree one was started from stays. */
	ownedRuns: readonly RunEntry[]
	/** The processes and their working folders, or why they are not known; listed once per plan, when first asked. */
	processes: () => readonly ProcessFolder[] | string
}): Keep | undefined {
	const reachedBy = linkReaching({ folder: params.worktree, links: params.links })
	if (reachedBy) return { kept: `the link ${reachedBy} points to it`, keepKind: 'link' }
	const ownedRun = mutationRunKeeping({ runs: params.ownedRuns, folder: params.worktree })
	if (ownedRun) return { kept: ownedRun, keepKind: 'inUse' }
	const keptByWork = workKeeping(params)
	// a forced removal's line stands only once the checks naming the files it would delete pass
	if (keptByWork && !keptByWork.forced) return keptByWork
	if (params.pending || existsSync(handoverLockPath(params.worktree)))
		return { kept: 'a hand-over is pending in it', keepKind: 'handover' }
	// before the status read: status compares no path a flag hides, so it says nothing about its edits
	const hidden = hiddenEditKeeping(params.worktree)
	if (hidden) return hidden
	if (
		readGit({
			root: params.worktree,
			args: [...WORKTREE_STATUS_ARGUMENTS],
		}).trim()
	)
		return { kept: 'uncommitted changes', keepKind: 'dirty' }
	const keptByReflog = noOwnCommitReason({
		root: params.repository,
		branch: params.branch,
		baselineHead: readHygieneBaseline(params.worktree)?.head,
	})
	if (keptByReflog) return { kept: keptByReflog, keepKind: 'branch' }
	const ignored = removableIgnored({ worktree: params.worktree, main: params.repository }).kept
	if (ignored.length > IGNORED_FILES_SHOWN)
		return {
			kept: `${ignored.length} ignored files git worktree remove would delete, first: ${ignored.slice(0, IGNORED_FILES_SHOWN).join(', ')}`,
			keepKind: 'files',
		}
	if (ignored.length)
		return {
			kept: `ignored files git worktree remove would delete: ${ignored.join(', ')}`,
			keepKind: 'files',
		}
	// last: the processes are listed only for a worktree every other rule lets go
	return (
		whyKeepByProcess({ worktree: params.worktree, processes: params.processes() }) ?? keptByWork
	)
}

/** The keep of a worktree with a path hidden from git status, or of one where that cannot be read (never a throw). */
function hiddenEditKeeping(worktree: string): Keep | undefined {
	try {
		return hiddenFlagKeepOf({ worktree })
	} catch (error) {
		const kept = fillMessage({
			template: PRUNE_HIDDEN_UNREAD_REASON,
			values: { reason: errorTextOf(error) },
		}).replaceAll('\n', ' ')
		return { kept, keepKind: 'unread' }
	}
}

/**
 * The plan's items with no `git worktree prune` while a worktree whose folder is gone is kept: that one command
 * unregisters every such worktree, and would delete the kept one's HEAD reflog.
 */
function holdGonePrunes(params: { items: readonly PruneItem[]; repository: string }): PruneItem[] {
	const prune = worktreePruneCommand(params.repository)
	const goneKept = params.items.filter(
		// a folder left without its `.git` is unregistered by that command too
		(item) =>
			item.kind === 'worktree' && item.kept !== undefined && !existsSync(join(item.name, '.git')),
	)
	if (goneKept.length === 0) return [...params.items]
	return params.items.map(function holdPrune(item): PruneItem {
		if (item.kind !== 'worktree' || item.command !== prune) return item
		return {
			kind: 'worktree',
			name: item.name,
			...(item.branch !== undefined && { branch: item.branch }),
			kept: fillMessage({
				template: GONE_WORKTREE_HELD,
				values: { worktrees: goneKept.map((kept) => kept.name).join(', ') },
			}),
			keepKind: 'lostWork',
		}
	})
}

/** The commits removing `worktree` would lose, named; the unread read that keeps it, with its route; none. */
function lostWorkKeeping(params: {
	repository: string
	worktree: string
}): (Keep & { forced: boolean }) | undefined {
	try {
		const loss = readLostWork({
			root: params.repository,
			removes: { worktrees: [params.worktree], branches: [] },
			landedTips: [],
		})
		const deletion = deletionOf({
			loss,
			landed: { landed: [] },
			routes: {
				again: DELETION_ROUTES.worktreePrune,
				anyway: routeOf({
					template: DELETION_ROUTES.removeWorktree,
					values: { main: params.repository, worktree: params.worktree },
				}),
			},
		})
		// a damaged read's line ends on `git worktree remove --force`
		const forced = 'unread' in loss && loss.unread.kind === 'damaged'
		if ('unread' in deletion) return { kept: deletion.unread, keepKind: 'unread', forced }
		return 'lost' in deletion
			? { kept: lostWorkText(deletion.lost), keepKind: 'lostWork', forced }
			: undefined
	} catch (error) {
		return { kept: (error as Error).message.trim(), keepKind: 'unread', forced: false }
	}
}

/**
 * Why a worktree's work keeps it, or undefined: its work not landed (no landed tip, and its branch's work not in the
 * base), a lot's commits made since its landing (Q1, its own worktree only), or the commits its removal would lose
 * (Q2: the worktree alone goes, its branch stays).
 */
function workKeeping(params: {
	repository: string
	worktree: string
	branch: string
	baseBranch: string
	baseRef: string
}): (Keep & { forced: boolean }) | undefined {
	const { repository, branch } = params
	const tip = readCommitOrNone({ root: repository, ref: `refs/heads/${branch}` })
	if (
		tip === undefined ||
		!isContainedIn({ root: repository, baseRef: params.baseRef, commit: tip })
	)
		return {
			kept: fillMessage({
				template: NOT_LANDED_TEXTS.unlanded,
				values: { base: params.baseBranch },
			}),
			keepKind: 'unlanded',
			forced: false,
		}
	return lostWorkKeeping({ repository, worktree: params.worktree })
}

/**
 * The item of the lot a worktree or branch is (`lotItemOf` on the worktree, the branch and the root link, a match by
 * the link alone counting only when held: a link to a closed lot naming another worktree leaves it to prune's rules),
 * else of the lot a review or verify throwaway name points to (`<lot worktree>-round-<n>` beside the lot's worktree,
 * or on `<lot branch>-round-<n>`), asked the same way; undefined for no lot's item.
 */
function throwawayLotItemOf(params: {
	items: LotItems
	worktree: string | undefined
	branch: string | undefined
}): LotItem | undefined {
	const { items, worktree, branch } = params
	const lotWorktree =
		worktree === undefined ? undefined : THROWAWAY_WORKTREE_PATTERN.exec(basename(worktree))?.[1]
	const lotBranch = branch === undefined ? undefined : THROWAWAY_BRANCH_PATTERN.exec(branch)?.[1]
	return (
		ownLotItemOf({ items, worktree, branch }) ??
		ownLotItemOf({
			items,
			worktree:
				lotWorktree === undefined || worktree === undefined
					? undefined
					: join(dirname(worktree), lotWorktree),
			branch: lotBranch,
		})
	)
}

/** The lot item of a worktree or branch on every key; one found by the root link alone only when it is held. */
function ownLotItemOf(params: {
	items: LotItems
	worktree: string | undefined
	branch: string | undefined
}): LotItem | undefined {
	const { items, worktree, branch } = params
	if (worktree === undefined && branch === undefined) return undefined
	const linked = lotItemOf({ items, worktree, branch, link: true })
	return linked?.held ? linked : lotItemOf({ items, worktree, branch })
}

/** git answers real paths (`/private/var` for `/var` on macOS): a path under `folder` spelled as `folder` is. */
function spellUnder(params: { path: string; folder: string }): string {
	const realFolder = realpathSync(params.folder)
	return params.path.startsWith(`${realFolder}/`)
		? join(params.folder, params.path.slice(realFolder.length + 1))
		: params.path
}

/** The git folder every worktree of the repository `root` belongs to shares; undefined when `root` is in none. */
function commonFolderOf(root: string): string | undefined {
	if (!existsSync(root)) return undefined
	const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
		cwd: root,
		encoding: 'utf8',
	})
	return common.status === 0 ? common.stdout.trim() : undefined
}

function handoverStateOf(handover: HandoverFolder): string {
	return existsSync(handover.lotsFile.repository) ? handoverState(handover) : 'repository missing'
}

/**
 * One line of a reclaim plan: the action, the worktree under the workspace, then why it is kept or trashed and what
 * would move (`park  .worktrees/0002-cli-x  6 files, 1.2 kB`).
 *
 * @intent show every worktree's fate before anything moves
 * @internal
 */
export function reclaimItemLine(params: { item: ReclaimItem; workspace: string }): string {
	const { item } = params
	const name = relative(params.workspace, item.worktree) || item.worktree
	if (item.action === 'keep') return `keep  ${name}  ${item.reason ?? ''}`
	const counted = `${item.files} files, ${formatSize(item.bytes)}`
	return `${item.action}  ${name}  ${item.reason ? `${item.reason}; ` : ''}${counted}`
}

/**
 * The total of the items that move: `total: <n> worktrees, <n> files, <size>`.
 *
 * @intent say what a reclaim frees in one line
 * @internal
 */
export function reclaimTotalLine(items: readonly ReclaimItem[]): string {
	const moving = items.filter((item) => item.action !== 'keep')
	const files = moving.reduce((sum, item) => sum + item.files, 0)
	const bytes = moving.reduce((sum, item) => sum + item.bytes, 0)
	return `total: ${moving.length} worktrees, ${files} files, ${formatSize(bytes)}`
}

/** A size with its unit, each 1000 times the one before: `512 B`, `1.2 kB`, `340.5 MB`. */
function formatSize(bytes: number): string {
	let size = bytes
	let unit = 0
	while (size >= 1000 && unit < RECLAIM_SIZE_UNITS.length - 1) {
		size /= 1000
		unit++
	}
	return `${unit === 0 ? size : size.toFixed(1)} ${RECLAIM_SIZE_UNITS[unit]}`
}

/** What a reclaim reads once for the repository: files, and one `git worktree list`. */
function readReclaimContext(params: {
	repository: string
	workspace: string
	cutoff: Date
	processes: readonly ProcessFolder[] | string
	links: readonly FolderLink[]
}): ReclaimContext {
	const { repository } = params
	const mainLock = readPackageLockText({ worktree: repository })
	// the store and its registry read once: the lots' holds and the hand-overs
	const lotItems = readLotItems({ repository })
	return {
		...params,
		mainLockKey: mainLock === undefined ? undefined : computeLockKey({ text: mainLock }),
		listed: listWorktrees(repository),
		// a failed lot keeps its worktree (the safer side), as prune's keep rule does
		lotItems,
		handovers: lotItems.entries,
		runs: readOwnedRuns(repository),
	}
}

/** The main checkout's item: always kept. */
function mainCheckoutItem(repository: string): ReclaimItem {
	return {
		repository,
		worktree: repository,
		action: 'keep',
		reason: RECLAIM_KEEP_REASONS.main,
		files: 0,
		bytes: 0,
	}
}

/** The worktree is one of the settled lots' (`ReclaimContext.settled`). */
function isSettled(params: {
	worktree: string
	settled: ReadonlySet<string> | undefined
}): boolean {
	return params.settled?.has(realPathOf(params.worktree)) === true
}

/**
 * The fate of one linked worktree: kept by the first keep rule that holds; else its node_modules parked or trashed.
 * A review throwaway is reclaimed like any idle worktree: its code is never touched. A settled lot's worktree is
 * never parked: a park frees no space.
 */
function decideReclaim(params: { listed: ListedWorktree; context: ReclaimContext }): ReclaimItem {
	const { context } = params
	const worktree = spellUnder({ path: params.listed.path, folder: dirname(context.repository) })
	const base = { repository: context.repository, worktree }
	const kept = whyKeepReclaimed({ listed: params.listed, worktree, context })
	if (kept !== undefined) return keepItemOf({ ...base, ...kept })
	const decided = decideNodeModules({ ...base, mainLockKey: context.mainLockKey })
	const trashed = decided.action === 'park' && isSettled({ worktree, settled: context.settled })
	return trashed ? { ...decided, action: 'trash' } : decided
}

function keepItemOf(params: { repository: string; worktree: string } & ReclaimKeep): ReclaimItem {
	return { ...params, action: 'keep', files: 0, bytes: 0 }
}

/**
 * The first keep rule of the invariant that holds for the worktree, or undefined: not on disk, an open lot names it,
 * locked, a process or a mutation run works in it (or the processes are not known: flagged), a link reaches it, a
 * hand-over runs in it or an open one names it, git activity after the cutoff (not for a settled lot's worktree).
 */
function whyKeepReclaimed(params: {
	listed: ListedWorktree
	worktree: string
	context: ReclaimContext
}): ReclaimKeep | undefined {
	const { worktree, context } = params
	if (!existsSync(worktree)) return { reason: RECLAIM_KEEP_REASONS.missing }
	// a held lot only, by its worktree or its root link: an open lot's throwaways are reclaimed like any idle worktree
	const lotItem = lotItemOf({ items: context.lotItems, worktree, link: true })
	if (lotItem?.held) return { reason: lotItem.reason }
	if (params.listed.locked) return { reason: RECLAIM_KEEP_REASONS.locked }
	const working = whyKeepByProcess({ worktree, processes: context.processes })
	if (working !== undefined)
		return {
			reason: working.kept,
			...(typeof context.processes === 'string' && { processesNotKnown: true }),
		}
	const run = mutationRunKeeping({ runs: context.runs, folder: worktree })
	if (run !== undefined) return { reason: run }
	const reachedBy = linkReaching({ folder: worktree, links: context.links })
	if (reachedBy !== undefined)
		return { reason: RECLAIM_KEEP_REASONS.link.replace('{link}', reachedBy) }
	if (existsSync(handoverLockPath(worktree)))
		return { reason: RECLAIM_KEEP_REASONS.handoverRunning }
	const cutoff = isSettled({ worktree, settled: context.settled }) ? undefined : context.cutoff
	const reason =
		whyKeepByHandover({ worktree, handovers: context.handovers }) ??
		whyKeepByActivity({ worktree, cutoff, workspace: context.workspace })
	return reason === undefined ? undefined : { reason }
}

/** A process works in the worktree (its pid), or the processes are not known (why); undefined when none does. */
function whyKeepByProcess(params: {
	worktree: string
	processes: readonly ProcessFolder[] | string
}): Keep | undefined {
	if (typeof params.processes === 'string')
		return { kept: params.processes, keepKind: 'processesUnknown' }
	const working = processWorkingIn({ processes: params.processes, folder: params.worktree })
	if (!working) return undefined
	const kept = RECLAIM_KEEP_REASONS.process.replace('{pid}', String(working.pid))
	return { kept, keepKind: 'inUse' }
}

/** An entry of the hand-over registry neither committed nor abandoned names the worktree: its name and state. */
function whyKeepByHandover(params: {
	worktree: string
	handovers: readonly StoreEntry[]
}): string | undefined {
	const real = realPathOf(params.worktree)
	const open = params.handovers.find(
		(entry) => entry.state === 'pending' && realPathOf(entry.worktree) === real,
	)
	return (
		open &&
		RECLAIM_KEEP_REASONS.handover.replace('{name}', open.name).replace('{state}', open.state)
	)
}

/**
 * The latest write after the cutoff of the worktree's index, HEAD or reflog, in its own git folder (read without git:
 * a status would refresh the index); undefined when none is that recent, or with no cutoff to be after.
 */
function whyKeepByActivity(params: {
	worktree: string
	cutoff: Date | undefined
	workspace: string
}): string | undefined {
	const { cutoff } = params
	const gitFolder = gitFolderAbove(params.worktree)
	if (gitFolder === undefined || !isDirectory(gitFolder)) return RECLAIM_KEEP_REASONS.noGitFolder
	if (cutoff === undefined) return undefined
	const latest = RECLAIM_ACTIVITY_FILES.map((file) => join(gitFolder, file))
		.flatMap(function writtenAt(path) {
			try {
				return [{ path, at: statSync(path).mtime }]
			} catch {
				return []
			}
		})
		.filter((written) => written.at > cutoff)
		.sort((left, right) => right.at.getTime() - left.at.getTime())[0]
	if (latest === undefined) return undefined
	return RECLAIM_KEEP_REASONS.activity
		.replace('{file}', relative(params.workspace, latest.path))
		.replace('{at}', latest.at.toISOString())
}

/**
 * An idle worktree's node_modules: kept when absent or a link (never followed); parked when its lock key is the main
 * checkout's and it installs that lock; else trashed with why.
 */
function decideNodeModules(params: {
	repository: string
	worktree: string
	mainLockKey: string | undefined
}): ReclaimItem {
	const base = { repository: params.repository, worktree: params.worktree }
	const nodeModules = join(params.worktree, 'node_modules')
	if (isLink(nodeModules))
		return keepItemOf({ ...base, reason: RECLAIM_KEEP_REASONS.nodeModulesLink })
	if (!isDirectory(nodeModules))
		return keepItemOf({ ...base, reason: RECLAIM_KEEP_REASONS.noNodeModules })
	const counted = countTree(nodeModules)
	const trashReason = whyTrashNodeModules(params)
	return trashReason === undefined
		? { ...base, action: 'park', ...counted }
		: { ...base, action: 'trash', reason: trashReason, ...counted }
}

/**
 * Why the worktree's node_modules cannot be parked: no lock, the main checkout has none, another lock key than the
 * main checkout's, or it does not install its lock; undefined when it parks.
 */
function whyTrashNodeModules(params: {
	worktree: string
	mainLockKey: string | undefined
}): string | undefined {
	const lockText = readPackageLockText({ worktree: params.worktree })
	if (lockText === undefined) return RECLAIM_TRASH_REASONS.noLock
	if (params.mainLockKey === undefined) return RECLAIM_TRASH_REASONS.mainNoLock
	const key = computeLockKey({ text: lockText })
	if (key !== params.mainLockKey)
		return RECLAIM_TRASH_REASONS.otherKey
			.replace('{key}', key.slice(0, POOL_MISS_KEY_LENGTH))
			.replace('{main}', params.mainLockKey.slice(0, POOL_MISS_KEY_LENGTH))
	const check = checkNodeModules({ worktree: params.worktree, lockText })
	if (check.notChecked !== undefined)
		return RECLAIM_TRASH_REASONS.notChecked.replace('{reason}', check.notChecked)
	if (check.problems.length === 0) return undefined
	return RECLAIM_TRASH_REASONS.differs.replace('{count}', String(check.problems.length)).replace(
		'{problems}',
		check.problems
			.slice(0, NODE_MODULES_PROBLEMS_SHOWN)
			.map((problem) => `${problem.package} ${problem.problem}`)
			.join(', '),
	)
}

/**
 * The files and links under `folder` (links never followed) and their size in bytes; what goes meanwhile (another
 * reclaim) is left out.
 */
function countTree(folder: string): { files: number; bytes: number } {
	let files = 0
	let bytes = 0
	const pending = [folder]
	for (let current = pending.pop(); current !== undefined; current = pending.pop())
		for (const entry of readEntries(current)) {
			const path = join(current, entry.name)
			if (entry.isDirectory()) pending.push(path)
			else {
				files++
				bytes += sizeOf(path)
			}
		}
	return { files, bytes }
}

/** The entries of `folder`; none when it is gone. */
function readEntries(folder: string): Dirent[] {
	try {
		return readdirSync(folder, { withFileTypes: true })
	} catch {
		return []
	}
}

/** The size of the file or link itself (never what a link points to); 0 when it is gone. */
function sizeOf(path: string): number {
	try {
		return lstatSync(path).size
	} catch {
		return 0
	}
}

/**
 * One planned move carried out: nothing when what it moves is gone (another reclaim) or a keep rule now holds (its
 * line says why), else the park or the trash of its node_modules; a move that throws is refused with its line. The
 * repository's context as the move left it.
 */
function moveReclaimItem(params: {
	item: ReclaimItem
	context: ReclaimContext
	/** How many pool entries the repository keeps; a park only. */
	cap: number | undefined
	now: Date
	spawner: BackgroundSpawner
}): { outcome: ReclaimOutcome; context: ReclaimContext } {
	const { item, context } = params
	const name = relative(context.workspace, item.worktree) || item.worktree
	function notMoved(kept: ReclaimKeep): { outcome: ReclaimOutcome; context: ReclaimContext } {
		return {
			outcome: {
				worktree: item.worktree,
				line: `kept  ${name}  ${kept.reason}`,
				moved: false,
				...(kept.processesNotKnown && { processesNotKnown: true }),
			},
			context,
		}
	}
	if (!isPresent(join(item.worktree, 'node_modules'))) return notMoved({ reason: RECLAIM_GONE })
	const fresh = recheckReclaim({ item, context })
	if (fresh.action !== item.action)
		return notMoved({
			reason: fresh.reason ?? `now ${fresh.action}, not ${item.action}: nothing done`,
			...(fresh.processesNotKnown && { processesNotKnown: true }),
		})
	let moved: { done: string; to: string } | { refused: string }
	try {
		moved =
			item.action === 'park'
				? parkReclaimed({
						item,
						context,
						cap: params.cap,
						now: params.now,
						spawner: params.spawner,
					})
				: trashReclaimed({ item, context, now: params.now, spawner: params.spawner })
	} catch (error) {
		// a last resort: this item stops with its line, the next ones still run
		return {
			outcome: {
				worktree: item.worktree,
				line: `refused  ${name}  ${item.action}: ${(error as Error).message}; ${whereNowOf(item)}`,
				moved: false,
			},
			context,
		}
	}
	if ('refused' in moved) return notMoved({ reason: moved.refused })
	return {
		outcome: { worktree: item.worktree, line: `${moved.done}  ${name}  ${moved.to}`, moved: true },
		context,
	}
}

/** Where what a move that threw was moving is now, as far as the worktree tells: still there, or gone from it. */
function whereNowOf(item: ReclaimItem): string {
	const unknown = 'where it went is unknown (see .worktrees/_pool-* and _trash/)'
	return isPresent(join(item.worktree, 'node_modules'))
		? 'node_modules still in place'
		: `node_modules no longer in the worktree, ${unknown}`
}

/**
 * The item decided again just before its move: the keep rules from `context` (read once per execution) with the facts
 * of this worktree read now (its lock, its git activity, a hand-over running in it); kept when git no longer lists
 * it. What its node_modules holds is not read again: a park checks it itself, a trash needs no check.
 */
function recheckReclaim(params: { item: ReclaimItem; context: ReclaimContext }): ReclaimItem {
	const { item, context } = params
	const base = { repository: item.repository, worktree: item.worktree }
	const real = realPathOf(item.worktree)
	const listed = context.listed.slice(1).find((entry) => realPathOf(entry.path) === real)
	if (listed === undefined)
		return keepItemOf({
			...base,
			reason: RECLAIM_KEEP_REASONS.unlisted.replace('{repository}', item.repository),
		})
	const locked = listed.locked === true || isLockedNow(item.worktree)
	const kept = whyKeepReclaimed({
		listed: { ...listed, ...(locked && { locked }) },
		worktree: item.worktree,
		context,
	})
	if (kept !== undefined) return keepItemOf({ ...base, ...kept })
	if (isLink(join(item.worktree, 'node_modules')))
		return keepItemOf({ ...base, reason: RECLAIM_KEEP_REASONS.nodeModulesLink })
	return item
}

/** `git worktree lock` holds the worktree now: the lock file in its own git folder (read without git). */
function isLockedNow(worktree: string): boolean {
	const gitFolder = gitFolderAbove(worktree)
	return gitFolder !== undefined && existsSync(join(gitFolder, WORKTREE_LOCKED_FILE))
}

/** The worktree's node_modules saved into its repository's pool cache: where it went, or why not. */
function parkReclaimed(params: {
	item: ReclaimItem
	context: ReclaimContext
	cap: number | undefined
	now: Date
	spawner: BackgroundSpawner
}): { done: string; to: string } | { refused: string } {
	const { item } = params
	const worktreesFolder = join(params.context.workspace, WORKTREES_FOLDER)
	const saved = createPoolCache({
		repository: item.repository,
		worktreesFolder,
		spawner: params.spawner,
		cap: params.cap,
	}).save({
		checkout: item.worktree,
		lockText: readPackageLockText({ worktree: item.worktree }),
		now: params.now,
	})
	if ('refused' in saved) return saved
	const to = `node_modules -> ${relative(params.context.workspace, join(worktreesFolder, saved.parked))}`
	// the entry is whole: what failed after it (an eviction, the caches' trash) is said, the park stands
	return { done: 'parked', to: saved.note === undefined ? to : `${to}; ${saved.note}` }
}

/** The worktree's node_modules renamed into the trash: where it went, or why not. */
function trashReclaimed(params: {
	item: ReclaimItem
	context: ReclaimContext
	now: Date
	spawner: BackgroundSpawner
}): { done: string; to: string } | { refused: string } {
	const { item, context } = params
	const worktreesFolder = join(context.workspace, WORKTREES_FOLDER)
	let trashed: string
	try {
		trashed = trashFolder({
			folder: join(item.worktree, 'node_modules'),
			worktreesFolder,
			now: params.now,
			spawner: params.spawner,
		}).trashed
	} catch (error) {
		return { refused: `${(error as Error).message}: nothing done` }
	}
	return { done: 'trashed', to: `node_modules -> ${relative(context.workspace, trashed)}` }
}
