import type { RemovalBy } from '../events/cards-log.types.ts'
import type { ProcessFolder } from '../worktree/worktree.types.ts'
import type { ListedWorktree, NodeModulesCheck } from '../worktree/worktree.types.ts'
import type { DeclarationArchive, ReadDeclaration } from './archived-declarations.types.ts'
import type { CloseSettle } from './close-targets.types.ts'
import type { CloseTarget, StoreEntry } from './handover.types.ts'

/** What `whyKeep` lets go: the worktree, the commits only its branch's reflog holds once it goes, the archives to write. */
export type Kept = {
	worktree: ListedWorktree
	/** The branch the worktree is on: the target's, compared before it is let go. */
	branch: string
	dropped: string | undefined
	/** The lot files the close counted, read again right before the move. */
	read: ReadDeclaration[]
	/** The lot's own declarations to archive into its lot folder before the worktree moves. */
	archives: DeclarationArchive[]
}

/**
 * Why a target's worktree stays. `ownFilesOnly` when the files `git status` lists in it are the one reason: every rule
 * after that one would let it go. Any other reason says false.
 */
export type KeepDecision = { kept: string; ownFilesOnly: boolean }

/** What the rules after a worktree's own files read: its commits, its declarations, its ignored files. */
export type WorktreeContents = {
	target: Exclude<CloseTarget, { kind: 'unknown' }>
	worktree: ListedWorktree
	/** The branch the worktree is on: the target's. */
	branch: string
	/** The folder holding the landed fact and the identity the target closes by. */
	landedFolder: string
	main: string
	/** Every entry of the registry: its archives cover ignored files. */
	registered: readonly StoreEntry[]
	/** The verb that runs: an unread commit read is routed back to it. */
	by: RemovalBy
}

/**
 * One target's decision before anything moves: kept with why, closed already (nothing to move), or let go with the
 * check of its `node_modules` made where it is.
 */
export type Decision =
	| KeepDecision
	| { alreadyClosed: true }
	| (Kept & { check: NodeModulesCheck | undefined; checkedLockText: string | undefined })

/** What a close's decisions read: the targets and where they are, read once. */
export type CloseDecisionParams = {
	/** Where the registry is looked for (a worktree or the main checkout of the repository). */
	cwd: string
	/** The folder the command runs from: a worktree holding it is kept. */
	runFrom: string
	/** The verb that runs: an unread worktree's line routes back to it. */
	by: RemovalBy
	settled: CloseSettle
	/** Lists the processes and their working folders; a throw is "not known". Default: the system's. */
	listProcesses?: () => ProcessFolder[] | string
	/** Where rehearsal clones are made: their links are read with the workspace's. Default: none. */
	scratchRoots?: readonly string[]
	/**
	 * The registry's entries as the caller reads them: a dry plan passes a merged lot's entry as committed, since its
	 * acts commit it before anything moves. Default: the registry read now.
	 */
	registered?: readonly StoreEntry[]
}

/** What the decisions read once and the acts use: the repository, the registry, the targets and their keys. */
export type CloseContext = {
	main: string
	store: string | undefined
	worktreesFolder: string
	registered: readonly StoreEntry[]
	targets: CloseTarget[]
	keys: string[]
	lotOwners: Map<string, string>
	cardsLog: string
}
