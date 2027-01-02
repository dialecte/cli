import type { PathMove } from '../lib/store/brief-moves.types.ts'
import type { ParsedBrief } from '../lib/store/brief.types.ts'

/** The lot's effective scope, or the count of its scope lines that do not read. */
export type ScopeRead = { entries: readonly string[] } | { unreadable: number }

/** The paths the lot committed, or why they cannot be read. */
export type CommittedRead = { paths: string[] } | { failure: string }

export type JudgeNewBriefParams = {
	lot: string
	/** The stored brief, as parsed. */
	old: unknown
	/** The new brief, as parsed. */
	next: Record<string, unknown>
	/** The lot's repository, whose lists the public-text checks read. */
	root: string
	/** The plan entry ids no public text may hold. */
	ids: ReadonlySet<string>
	/** Called only when the new brief moves a path. */
	scope: () => ScopeRead
	/** Called only when the new brief moves a path that the scope check passes. */
	committed: () => CommittedRead
}

/** The new brief as parsed with its moves, or its refusal, without verb and tail. */
export type JudgedBrief = { brief: ParsedBrief; moves: PathMove[] } | { refusal: string }
