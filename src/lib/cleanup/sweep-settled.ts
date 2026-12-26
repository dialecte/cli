/**
 * The sweep of a repository's settled lots: the committed lots, and the ready ones with a change request, that still
 * hold a worktree or a recorded throwaway, settled, and those landed past the grace closed by `lot prune`'s plan and
 * act without branches; a settled lot's worktree that stays gives back its node_modules. One sweep at a time: a pid lock in the store, never waited for.
 */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { errorTextOf } from '../error-reason.ts'
import { realPathOf, realPathThroughAncestors } from '../file-system.ts'
import { readLanding } from '../handover/land-record.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { releasePidLock, takePidLock } from '../pid-lock.ts'
import { jsonOf, printLines, textOf } from '../print/print.ts'
import { readLotItems } from '../store/lot-items.ts'
import { readCheckedLotState, registryOfLotFolder } from '../store/lot-records.ts'
import { isClosedState, lotState } from '../store/lot-state.ts'
import { listLotFolderNames } from '../store/store-folder.ts'
import { listWorktrees } from '../worktree/add-worktree.ts'
import { executeReclaim, planReclaim } from '../worktree/prune-worktrees.ts'
import { RECLAIM_OLDER_THAN_DAYS } from '../worktree/worktree.constants.ts'
import { actLotPrune, outcomeKeyOf } from './act-lot-prune.ts'
import { readLotPruneFacts, recordedThrowawayPathsOf } from './lot-prune-facts.ts'
import { PRUNE_PLAN_TEXTS } from './plan-lot-prune.constants.ts'
import { planLotPrune } from './plan-lot-prune.ts'
import {
	SWEEP_FAILED,
	SWEEP_GRACE_MINUTES,
	SWEEP_KEEP_LABELS,
	SWEEP_KIND_LABELS,
	SWEEP_LEFT_LINE,
	SWEEP_LEFT_REASON,
	SWEEP_LINE,
	SWEEP_LINE_NONE_KEPT,
	SWEEP_LOCK_FILE,
	SWEEP_OUTSIDE_LINE,
	SWEEP_OUTSIDE_NOT_COUNTED,
	SWEEP_REASON_COUNT,
	SWEEP_REASON_SEPARATOR,
	SWEEP_RECLAIM_FAILED,
	SWEEP_SKIPPED,
} from './sweep-settled.constants.ts'

import type { CommandResult } from '../command-result.types.ts'
import type { HostAdapter } from '../host/host.types.ts'
import type { PrintedText } from '../print/print.types.ts'
import type { ListedWorktree } from '../worktree/worktree.types.ts'
import type { LotPruneOutcomes } from './act-lot-prune.types.ts'
import type { KeepKind } from './keep.types.ts'
import type {
	LotFacts,
	LotPruneFacts,
	MissingRepository,
	RepositoryFacts,
} from './lot-prune-facts.types.ts'
import type { LotPrunePlan } from './plan-lot-prune.types.ts'
import type {
	KeptItem,
	LeftLot,
	OutsideRead,
	ReclaimedItem,
	SweepCounts,
	SweepKind,
	SweepLot,
	SweepParams,
	SweepResult,
	SweepRun,
	SweptItem,
	SweptRun,
} from './sweep-settled.types.ts'

/**
 * The worktrees and recorded throwaways of the repository's settled lots but those `named`, closed on the proof `lot
 * close` asks. A sweep that cannot run or breaks answers its one line, it never throws.
 *
 * @intent leave no merged lot's worktree on disk, and never stop the verb the sweep runs from
 * @internal
 */
export function sweepOf(params: SweepParams): SweepResult {
	try {
		return sweepOtherLotsOf(params)
	} catch (error) {
		return { skipped: sweepFailureOf({ template: SWEEP_FAILED, error }) }
	}
}

/**
 * `template` with its `{message}` filled by what was thrown, on one line.
 *
 * @intent say a failure beside a verb in one line
 * @internal
 */
export function sweepFailureOf(params: { template: string; error: unknown }): string {
	const message = errorTextOf(params.error).replaceAll('\n', ' ')
	return fillMessage({ template: params.template, values: { message } })
}

/** The sweep of every settled lot but those `named`, under the store's lock. */
function sweepOtherLotsOf(params: SweepParams): SweepResult {
	// no store, no lot: nothing to lock either
	if (!existsSync(params.store))
		return {
			candidates: [],
			closed: [],
			kept: [],
			hostUnread: [],
			leftLots: [],
			reclaimed: [],
			counts: { kinds: {}, keeps: {} },
			staleLots: [],
			reclaimFailed: undefined,
		}
	const lockPath = join(realPathOf(params.store), SWEEP_LOCK_FILE)
	const take = takePidLock({ lockPath, deadlineMs: 0 })
	if ('heldBy' in take)
		return {
			skipped: fillMessage({ template: SWEEP_SKIPPED, values: { n: String(take.heldBy.pid) } }),
		}
	try {
		return sweepLocked(params)
	} finally {
		releasePidLock({ lockPath })
	}
}

/** The sweep itself, its lock held: the lots listed, settled through the time-boxed host, then decided and acted. */
function sweepLocked(params: SweepParams): SweepRun {
	const listed = sweepLotsOf(params)
	const lots = listed.flatMap((one) => ('reason' in one ? [] : [one]))
	const leftLots = listed.filter((one) => 'reason' in one)
	const boxed = boxedHostOf({ host: params.host, deadline: params.deadline })
	const facts = readLotPruneFacts({
		lotFolders: lots.map((lot) => lot.lotFolder),
		host: boxed.host,
		now: params.now,
		runFrom: params.runFrom,
		by: 'lot-sweep',
		listProcesses: params.listProcesses,
		scratchRoots: params.scratchRoots,
	})
	// without a host, every lot git alone does not prove landed needed a host read
	const needed = params.host === undefined ? lots.flatMap((lot) => lot.hostRefs) : boxed.unread
	return runOfSweep({ sweep: params, lots, leftLots, facts, unread: needed })
}

/**
 * The store's real lots that may hold something to close: committed, or ready with a change request, their worktree
 * or a recorded throwaway registered or on disk; and the ones whose records cannot be read, left. By name, sorted.
 */
function sweepLotsOf(params: SweepParams): (SweepLot | LeftLot)[] {
	const registered = new Map(
		listWorktrees(params.repository).map((worktree) => [
			realPathThroughAncestors(worktree.path),
			worktree,
		]),
	)
	return listLotFolderNames({ store: params.store })
		.filter((name) => !params.named.includes(name))
		.sort()
		.flatMap((name) => sweepLotOf({ name, lotFolder: join(params.store, name), registered }))
}

/** The lot as the sweep lists it, or left when its records are damaged; none when its state is not swept or it holds nothing. */
function sweepLotOf(params: {
	name: string
	lotFolder: string
	registered: ReadonlyMap<string, ListedWorktree>
}): (SweepLot | LeftLot)[] {
	const { lotFolder, registered } = params
	const checked = readCheckedLotState({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	// nothing at the folder: it left the store since the listing
	if (checked === undefined) return []
	const identity = 'damage' in checked ? checked.identity : checked.input.identity
	if (identity?.simulated === true) return []
	if (identity === undefined || 'damage' in checked) return [leftLotOf(params)]
	const { state } = lotState(checked.input)
	const number = readLanding({ lotFolder })?.number
	if (state !== 'committed' && !(state === 'ready' && number !== undefined)) return []
	const paths = [
		...(typeof identity.worktree === 'string' ? [identity.worktree] : []),
		...recordedThrowawayPathsOf({ lotFolder }),
	].map(realPathThroughAncestors)
	if (!paths.some((path) => registered.has(path) || existsSync(path))) return []
	return [
		{
			lot: params.name,
			lotFolder,
			hostRefs: [identity.branch, ...(number === undefined ? [] : [String(number)])],
			// a locked one may sit on a volume not mounted now: it is decided, not stale
			stale: paths.filter((path) => {
				const worktree = registered.get(path)
				return worktree !== undefined && worktree.locked !== true && !existsSync(path)
			}),
		},
	]
}

/** A lot left for its records: its folder named. */
function leftLotOf(params: { name: string; lotFolder: string }): LeftLot {
	const values = { lotFolder: realPathOf(params.lotFolder) }
	return { lot: params.name, reason: fillMessage({ template: SWEEP_LEFT_REASON, values }) }
}

/** The host, a read starting past the deadline refused; `unread` fills with the refs refused, that way or by the host. */
function boxedHostOf(params: { host: HostAdapter | undefined; deadline: number }): {
	host: HostAdapter | undefined
	unread: readonly string[]
} {
	const { host, deadline } = params
	const unread: string[] = []
	if (host === undefined) return { host, unread }
	return {
		host: {
			...host,
			readChangeRequest: function readInTime(call) {
				const answer =
					Date.now() < deadline
						? host.readChangeRequest(call)
						: { refusal: SWEEP_KIND_LABELS.hostUnread }
				if (answer !== undefined && 'refusal' in answer) unread.push(call.ref)
				return answer
			},
		},
		unread,
	}
}

/**
 * What the sweep did: the lots not landed counted, the landed ones past the grace planned and acted, their items
 * closed or kept, their stale registrations counted. A lot within the grace is left to its owning lane, uncounted.
 */
function runOfSweep(params: {
	sweep: SweepParams
	lots: readonly SweepLot[]
	leftLots: LeftLot[]
	facts: LotPruneFacts
	/** The refs the host was not read for. */
	unread: readonly string[]
}): SweepRun {
	const gone = goneLotsOf(params.facts)
	const read = presentRepositoriesOf(params.facts).flatMap((repository) => repository.lots)
	const unlanded = new Set(read.filter((lot) => !('landed' in lot.settled)).map((lot) => lot.lot))
	const hostUnread = params.lots
		.filter((lot) => unlanded.has(lot.lot))
		.filter((lot) => lot.hostRefs.some((ref) => params.unread.includes(ref)))
		.map((lot) => lot.lot)
	const aged = new Set(
		read.filter((facts) => isPastGrace({ facts, now: params.sweep.now })).map((facts) => facts.lot),
	)
	const decided = params.lots.filter((lot) => aged.has(lot.lot))
	const { closed, kept } = actSweep({ sweep: params.sweep, facts: params.facts, decided })
	const reclaim = reclaimKept({ sweep: params.sweep, facts: params.facts, kept })
	const kinds: Record<SweepKind, number> = {
		notSettled: unlanded.size - hostUnread.length,
		hostUnread: hostUnread.length,
		staleRegistration: decided.reduce((sum, lot) => sum + lot.stale.length, 0),
		unreadable: params.leftLots.length,
		repositoryGone: gone.length,
	}
	const leftLots = [...params.leftLots, ...gone].sort((left, right) =>
		left.lot.localeCompare(right.lot),
	)
	return {
		candidates: decided.map((lot) => lot.lot),
		closed,
		kept,
		hostUnread,
		leftLots,
		reclaimed: reclaim.reclaimed,
		counts: {
			kinds: Object.fromEntries(Object.entries(kinds).filter(([, count]) => count > 0)),
			keeps: countedKeepsOf(kept),
		},
		staleLots: decided.filter((lot) => lot.stale.length > 0).map((lot) => lot.lot),
		reclaimFailed: reclaim.failed,
	}
}

/** The repositories that are still where their lots' identities name them. */
function presentRepositoriesOf(facts: LotPruneFacts): RepositoryFacts[] {
	return facts.repositories.filter(
		(repository): repository is RepositoryFacts => !('missing' in repository),
	)
}

/** The lots of a repository that is gone, left as `lot prune` names them: nothing of them is decided. */
function goneLotsOf(facts: LotPruneFacts): LeftLot[] {
	return facts.repositories
		.filter((repository): repository is MissingRepository => 'missing' in repository)
		.flatMap(({ missing, lots }) => {
			const reason = fillMessage({
				template: PRUNE_PLAN_TEXTS.repositoryGone,
				values: { main: missing },
			})
			return lots.map((lot) => ({ lot: lot.name, reason }))
		})
}

/** The lot landed, and long enough ago: read from the fact as settled now, one written by this run being new. */
function isPastGrace(params: { facts: LotFacts; now: Date }): boolean {
	const { settled } = params.facts
	if (!('landed' in settled)) return false
	return params.now.getTime() - Date.parse(settled.landed.at) >= SWEEP_GRACE_MINUTES * 60_000
}

/** The decided lots' worktrees and throwaways acted on: what closed and what stayed. Branches are `lot prune`'s. */
function actSweep(params: {
	sweep: SweepParams
	facts: LotPruneFacts
	decided: readonly SweepLot[]
}): { closed: SweptItem[]; kept: KeptItem[] } {
	const { sweep } = params
	const facts = decidedFactsOf(params)
	const plan = itemPlanOf(planLotPrune(facts))
	const outcomes = actLotPrune({
		plan,
		facts,
		by: 'lot-sweep',
		runFrom: sweep.runFrom,
		now: sweep.now,
		spawner: sweep.spawner,
		listProcesses: sweep.listProcesses,
		scratchRoots: sweep.scratchRoots,
		readLotItems,
	})
	return sweptOf({ plan, outcomes })
}

/**
 * The node_modules of each settled worktree the sweep kept for its uncommitted files alone, trashed unless a reclaim's
 * keep rule holds it: what became of each one planned to move. It reads every repository of the workspace: when one
 * breaks it, its one line, what the sweep closed standing.
 */
function reclaimKept(params: {
	sweep: SweepParams
	facts: LotPruneFacts
	kept: readonly KeptItem[]
}): { reclaimed: ReclaimedItem[]; failed: string | undefined } {
	const { repository, now, spawner, listProcesses, scratchRoots } = params.sweep
	const settled = new Set(
		params.kept
			.filter((item) => item.item === 'worktree')
			.map((item) => item.path)
			.filter((path) => isKeptForOwnFiles({ facts: params.facts, path })),
	)
	if (settled.size === 0) return { reclaimed: [], failed: undefined }
	const workspace = dirname(repository)
	try {
		const plan = planReclaim({
			workspace,
			now,
			// required by the plan; no settled worktree is kept for its activity
			olderThanDays: RECLAIM_OLDER_THAN_DAYS,
			listProcesses,
			scratchRoots,
			settled,
		})
		const outcomes = executeReclaim({
			plan,
			workspace,
			now,
			spawner,
			listProcesses,
			scratchRoots,
			settled,
		})
		// one outcome per item of the plan, in its order
		const reclaimed = outcomes
			.filter((_, index) => plan.items[index].action !== 'keep')
			.map(({ worktree, moved, line }) => ({ path: realPathOf(worktree), moved, line }))
		return { reclaimed, failed: undefined }
	} catch (error) {
		return { reclaimed: [], failed: sweepFailureOf({ template: SWEEP_RECLAIM_FAILED, error }) }
	}
}

/**
 * Whether the worktree is kept for its uncommitted files alone, said by every lot read that names it: none held on
 * purpose or open, the processes known.
 */
function isKeptForOwnFiles(params: { facts: LotPruneFacts; path: string }): boolean {
	return presentRepositoriesOf(params.facts).every(({ processes, lots }) =>
		lots
			.filter((lot) => lot.worktree?.path === params.path)
			.every(
				({ worktree, state, kept }) =>
					processes === 'known' &&
					isClosedState(state) &&
					kept === undefined &&
					worktree !== undefined &&
					'kept' in worktree &&
					worktree.keepKind === 'ownFiles',
			),
	)
}

/**
 * The facts of the decided lots alone. Left out: a lot worktree gone from disk, there is nothing there to decide; and
 * the hand-made worktrees `lot prune` matches to a lot, which a sweep never decides: they are counted outside.
 */
function decidedFactsOf(params: {
	facts: LotPruneFacts
	decided: readonly SweepLot[]
}): LotPruneFacts {
	const decided = new Map(params.decided.map((lot) => [lot.lot, lot]))
	return {
		repositories: presentRepositoriesOf(params.facts).map((repository) => ({
			...repository,
			lots: repository.lots.flatMap(function decidedLot(facts): LotFacts[] {
				const lot = decided.get(facts.lot)
				if (lot === undefined) return []
				const gone = facts.worktree !== undefined && lot.stale.includes(facts.worktree.path)
				const recorded = facts.throwaways.filter((throwaway) => !throwaway.handMade)
				return [{ ...facts, throwaways: recorded, worktree: gone ? undefined : facts.worktree }]
			}),
		})),
	}
}

/** The plan with its worktree and throwaway items only. */
function itemPlanOf(plan: LotPrunePlan): LotPrunePlan {
	return {
		repositories: plan.repositories.map((repository) => ({
			...repository,
			lots: repository.lots.map((lot) => ({
				...lot,
				items: lot.items.filter((item) => item.item !== 'branch'),
			})),
		})),
	}
}

/** Each planned item as closed, or kept with the reason its plan or its act gave. */
function sweptOf(params: { plan: LotPrunePlan; outcomes: LotPruneOutcomes }): {
	closed: SweptItem[]
	kept: KeptItem[]
} {
	const closed: SweptItem[] = []
	const kept: KeptItem[] = []
	for (const lot of params.plan.repositories.flatMap((repository) => repository.lots))
		for (const item of lot.items) {
			if (item.item === 'branch') continue
			const swept: SweptItem = { lot: lot.lot, item: item.item, path: item.name }
			const outcome =
				'kept' in item.decision
					? item.decision
					: params.outcomes.get(outcomeKeyOf({ lot: lot.lot, item }))
			if (outcome !== undefined && 'removed' in outcome) closed.push(swept)
			else if (outcome !== undefined && 'kept' in outcome)
				kept.push({ ...swept, reason: outcome.kept, keepKind: outcome.keepKind })
			else throw new Error(`no outcome for ${item.item} ${item.name} of lot ${lot.lot}`)
		}
	return { closed, kept }
}

/** How many items were kept under each kind. */
function countedKeepsOf(kept: readonly KeptItem[]): SweepCounts['keeps'] {
	const keeps = new Map<KeepKind, number>()
	for (const { keepKind } of kept) keeps.set(keepKind, (keeps.get(keepKind) ?? 0) + 1)
	return Object.fromEntries(keeps)
}

/**
 * The summary line of a sweep, beside the count of the worktrees made outside the engine.
 *
 * @intent say in one line what a sweep closed and why it kept the rest
 * @internal
 */
export function sweepLineOf(params: {
	run: SweepRun
	/** Undefined when they were not counted. */
	outside: number | undefined
}): string {
	const { closed, kept, counts } = params.run
	const counted: [number, string][] = [
		...(Object.keys(SWEEP_KIND_LABELS) as SweepKind[]).flatMap(function labelled(kind): [
			number,
			string,
		][] {
			const count = counts.kinds[kind]
			return count === undefined ? [] : [[count, SWEEP_KIND_LABELS[kind]]]
		}),
		...(Object.keys(SWEEP_KEEP_LABELS) as KeepKind[]).flatMap(function labelled(kind): [
			number,
			string,
		][] {
			const count = counts.keeps[kind]
			return count === undefined ? [] : [[count, SWEEP_KEEP_LABELS[kind]]]
		}),
	]
	const ofOwnKinds = Object.values(counts.kinds).reduce((sum, count) => sum + count, 0)
	const values = {
		n: String(sweptCountOf(params.run)),
		c: String(closed.length),
		o: params.outside === undefined ? SWEEP_OUTSIDE_NOT_COUNTED : String(params.outside),
	}
	if (counted.length === 0) return fillMessage({ template: SWEEP_LINE_NONE_KEPT, values })
	return fillMessage({
		template: SWEEP_LINE,
		values: {
			...values,
			m: String(kept.length + ofOwnKinds),
			reasons: counted
				.map(([count, reason]) =>
					fillMessage({
						template: SWEEP_REASON_COUNT,
						values: { count: String(count), reason },
					}),
				)
				.join(SWEEP_REASON_SEPARATOR),
		},
	})
}

/**
 * The summary line's `{n}`: the lots with an item closed or kept or a stale registration, and those left for a reason
 * of the sweep's own, each once.
 *
 * @intent count the lots a sweep has something to say about
 * @internal
 */
export function sweptCountOf(run: SweepRun): number {
	const named = [...run.closed, ...run.kept, ...run.leftLots].map((one) => one.lot)
	// a lot not settled or whose host was not read is decided nowhere else: it is in none of the lists above
	const undecided = (run.counts.kinds.notSettled ?? 0) + run.hostUnread.length
	return new Set([...named, ...run.staleLots]).size + undecided
}

/**
 * What the sweep and the count of outside worktrees have to say, in lines: the sweep's summary when it counted a lot,
 * with each worktree whose node_modules it went to move and each lot left, or why it did not run; the outside line when there is one; then what failed
 * beside them. None when neither has anything to say.
 *
 * @intent say a verb's sweep the same way on standard output and standard error
 * @internal
 */
export function sweepLinesOf(params: {
	/** Undefined when the verb did not sweep. */
	sweep: SweepResult | undefined
	outside: OutsideRead
}): string[] {
	const { sweep, outside } = params
	const count = 'worktrees' in outside ? outside.worktrees.length : undefined
	const lines: string[] = []
	if (sweep !== undefined && 'skipped' in sweep) lines.push(sweep.skipped)
	else if (sweep !== undefined && sweptCountOf(sweep) > 0)
		lines.push(
			sweepLineOf({ run: sweep, outside: count }),
			...sweep.reclaimed.map((item) => item.line),
			...sweep.leftLots.map((left) => fillMessage({ template: SWEEP_LEFT_LINE, values: left })),
		)
	if (count !== undefined && count > 0)
		lines.push(fillMessage({ template: SWEEP_OUTSIDE_LINE, values: { k: String(count) } }))
	return [...lines, ...failedLinesOf(params)]
}

/** The lines of what failed beside a sweep that ran: the reclaim of the kept worktrees, the outside count. */
function failedLinesOf(params: { sweep: SweepResult | undefined; outside: OutsideRead }): string[] {
	const { sweep, outside } = params
	const reclaim = sweep !== undefined && 'reclaimFailed' in sweep ? sweep.reclaimFailed : undefined
	return [reclaim, 'unread' in outside ? outside.unread : undefined].filter(
		(line) => line !== undefined,
	)
}

/**
 * `result` with `sweepLinesOf` named first; under `--json`, its object gains `swept` or `sweepSkipped`, and `outside`,
 * and what failed beside them, which no key holds, goes to standard error. Unchanged when there is nothing to say.
 *
 * @intent show what a verb's sweep did on every exit the verb takes
 * @internal
 */
export function withSweepOutput(params: {
	result: CommandResult
	/** Undefined when the verb did not sweep. */
	sweep: SweepResult | undefined
	outside: OutsideRead
	json: boolean
}): CommandResult {
	const { result, sweep, outside } = params
	if (!params.json) {
		const lines = sweepLinesOf(params)
		if (lines.length === 0) return result
		// the result's text is printed already: these lines are printed and joined before it
		return { ...result, output: `${textOf(lines)}\n${result.output}` as PrintedText }
	}
	const failed = failedLinesOf(params)
	if (failed.length > 0) printLines({ stream: 'stderr', lines: failed })
	const keys = {
		...(sweep !== undefined && 'skipped' in sweep && { sweepSkipped: sweep.skipped }),
		...(sweep !== undefined &&
			!('skipped' in sweep) &&
			sweptCountOf(sweep) > 0 && { swept: sweptKeyOf(sweep) }),
		...('worktrees' in outside && outside.worktrees.length > 0 && { outside: outside.worktrees }),
	}
	return Object.keys(keys).length === 0 ? result : withJsonKeys({ result, keys })
}

/** The run as `swept` holds it, without what only the lines say. */
function sweptKeyOf(run: SweepRun): SweptRun {
	const { candidates, closed, kept, hostUnread, leftLots, reclaimed, counts } = run
	return { candidates, closed, kept, hostUnread, leftLots, reclaimed, counts }
}

/**
 * The result of a verb whose `--json` output is an object, that object with `keys` beside its own.
 *
 * @intent add what ran beside a verb to its own answer
 * @internal
 */
export function withJsonKeys(params: {
	result: CommandResult
	keys: Record<string, unknown>
}): CommandResult {
	const { result, keys } = params
	const value = JSON.parse(result.output) as Record<string, unknown>
	return { ...result, output: jsonOf({ ...value, ...keys }, 2) }
}
