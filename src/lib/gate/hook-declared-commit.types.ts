/** The types of the commit-set verdict (`hook-declared-commit.ts`). */
import type { BriefLot } from '../store/brief.types.ts'
import type { StepResult } from './gate.types.ts'

/** What a commit does to an entry of the commit list: touches none, leaves it, commits it whole, or cuts it. */
export type EntryState = 'idle' | 'left' | 'committed' | 'split'

/**
 * Why a partial commit is refused with an entry and paths: it splits an entry, holds a path staged in a state the disk
 * does not hold (on disk as the lot base), leaves an earlier entry out, holds nothing, or has no judge.
 */
export type PathsRefusedReason = 'split' | 'reverted' | 'order' | 'empty' | 'no-base'

/** Why a commit is refused: a reason naming an entry and paths, two entries sharing a path, or paths in no entry. */
export type RefusedReason = PathsRefusedReason | 'overlap' | 'unplaced'

/** The refusal reasons rendered through one shared template each: every reason but `unplaced`, which has its own text per path count. */
export type SharedRefusedReason = Exclude<RefusedReason, 'unplaced'>

/** An entry of the commit list as the verdict reads it: its place, the touched paths it owns, its state and the paths it leaves. */
export type ListedEntry = {
	index: number
	paths: string[]
	state: EntryState
	leftPaths: string[]
}

/**
 * The verdict on a commit against the brief's commit list: the whole of the lot's work, a commit the list declares
 * (entry `index` of `of`, carrying `message`), or a refusal naming the entry and the paths it concerns.
 */
export type DeclaredCommit =
	| { kind: 'whole' }
	| { kind: 'declared'; index: number; of: number; message: string }
	| {
			kind: 'refused'
			reason: PathsRefusedReason
			entry: number | undefined
			paths: string[]
	  }
	| { kind: 'refused'; reason: 'overlap'; earlier: number; later: number; shared: string }
	| { kind: 'refused'; reason: 'unplaced'; paths: string[] }

/** A verdict whose paths all sit in an entry: every verdict but `unplaced`, judged against the list. */
export type JudgedCommit = Exclude<DeclaredCommit, { reason: 'unplaced' }>

/** The inputs of the verdict: the commit list, the lot's work, what the commit holds, what it leaves, the base kind. */
export type DeclaredCommitParams = {
	lots: BriefLot[]
	/** Held scoped paths changed from the base to the working tree. */
	work: string[]
	/** Held scoped paths changed from the base to the index. */
	done: string[]
	/** Held scoped paths changed from the index to the working tree. */
	left: string[]
	/** `head` when the lot has no base branch: no stable `done`, a partial cannot be judged. */
	baseKind: 'fork' | 'head'
}

/** A declared commit as the steps below the commit-set step read it: its place in the list and what it leaves out. */
export type DeclaredPartial = {
	/** Zero-based place of the commit's entry in the list. */
	index: number
	of: number
	/** The entry's message: the title its commit must carry. */
	message: string
	/** The held scoped paths the commit leaves out: all of them belong to the entries after its own. */
	left: string[]
}

/** The commit-set step's result, and the declared commit it found, when it found one. */
export type CommitSetRun = {
	result: StepResult
	declared: DeclaredPartial | undefined
}

/** Where git's commit message came from, as the environment git hands the `commit-msg` hook tells it. */
export type MessageSource = 'editor' | 'no-editor' | 'unknown'

/** The cleanups git applies to a commit message (`commit.cleanup`). */
export type CleanupMode = 'strip' | 'whitespace' | 'verbatim' | 'scissors'

/** Where the cleanup the hook read comes from: the config, the config narrowed to what git does without an editor, an unknown config value, or git's default. */
export type CleanupFrom = 'config' | 'config-no-editor' | 'config-unknown' | 'default'

/** The cleanup the hook read: its mode, where it comes from, and the configured `commit.cleanup` value, when one is set. */
export type CommitCleanup = {
	mode: CleanupMode
	from: CleanupFrom
	configured: string | undefined
}

/** A refusal rendered through the shared templates. */
export type SharedRefusal = Extract<JudgedCommit, { kind: 'refused' }>
