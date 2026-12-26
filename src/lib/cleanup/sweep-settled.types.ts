import type { HostAdapter } from '../host/host.types.ts'
import type {
	BackgroundSpawner,
	ListedWorktree,
	ProcessFolder,
} from '../worktree/worktree.types.ts'
import type { KeepKind } from './keep.types.ts'

/** What a sweep of a repository's settled lots takes. */
export type SweepParams = {
	/** The lot store. */
	store: string
	/** The repository's main checkout. */
	repository: string
	/** The lots the verb itself names, left to it; by name. */
	named: readonly string[]
	/** The time in epoch milliseconds from which no host read starts. */
	deadline: number
	now: Date
	host: HostAdapter | undefined
	/** Where the command runs from: a worktree it stands in is kept. */
	runFrom: string
	spawner: BackgroundSpawner
	listProcesses: () => ProcessFolder[] | string
	scratchRoots: readonly string[]
}

/** A lot the sweep may decide, before its landing is settled. */
export type SweepLot = {
	lot: string
	lotFolder: string
	/** What the host is asked about: its branch, and its recorded change request's number. */
	hostRefs: string[]
	/** Its worktree and recorded throwaways registered but gone from disk, by real path. */
	stale: string[]
}

/** A lot's worktree or recorded throwaway the sweep reached, by real path. */
export type SweptItem = { lot: string; item: 'worktree' | 'throwaway'; path: string }

/** An item the sweep kept, with why. */
export type KeptItem = SweptItem & { reason: string; keepKind: KeepKind }

/**
 * A lot the sweep left, with why: the store cannot read its records (its folder named), or its repository is gone (the
 * path its identity names).
 */
export type LeftLot = { lot: string; reason: string }

/** A reason of the sweep's own for leaving a lot: not one a close or prune producer gave. */
export type SweepKind =
	| 'notSettled'
	| 'hostUnread'
	| 'staleRegistration'
	| 'unreadable'
	| 'repositoryGone'

/**
 * Everything not closed, counted: lots left for a reason of the sweep's own, and items kept under the kind of their
 * keep. Their sum is the summary line's kept.
 */
export type SweepCounts = {
	kinds: Partial<Record<SweepKind, number>>
	keeps: Partial<Record<KeepKind, number>>
}

/** A kept worktree whose node_modules the sweep went to move, by real path: whether it moved, and the reclaim's own line. */
export type ReclaimedItem = { path: string; moved: boolean; line: string }

/** What one sweep did, as `lot start --json` holds it under `swept`. */
export type SweptRun = {
	/** The lots whose items the sweep decided: landed, past the grace, with a worktree or throwaway; by name, sorted. */
	candidates: string[]
	closed: SweptItem[]
	kept: KeptItem[]
	/** The lots whose landing needed a host read refused, by the host or for the deadline; by name. */
	hostUnread: string[]
	/** The lots left for their records or their repository; by name, sorted. */
	leftLots: LeftLot[]
	/** The kept worktrees whose node_modules were to move; `moved: false` when the move was refused, failed, or held back. */
	reclaimed: ReclaimedItem[]
	counts: SweepCounts
}

/**
 * What one sweep did, with what only its lines say. The summary line's `{n}` is the lots counted in `c` or `m`, each
 * once: those with an item closed or kept, a stale registration, or left for a reason of the sweep's own.
 */
export type SweepRun = SweptRun & {
	/** The decided lots with a stale registration; by name. */
	staleLots: string[]
	/** The line of the reclaim of the kept worktrees that failed, what the sweep closed standing; undefined when it ran. */
	reclaimFailed: string | undefined
}

/** What a sweep answers: what it did, or why it did not run. */
export type SweepResult = SweepRun | { skipped: string }

/** The worktrees made outside the engine, or the line saying why they were not counted. */
export type OutsideRead = { worktrees: ListedWorktree[] } | { unread: string }
