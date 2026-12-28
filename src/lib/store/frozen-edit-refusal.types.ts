import type { PackageDeclaration } from '../tdd/package-declaration.types.ts'
import type { LastEnd } from './last-end.types.ts'
import type { ObjectFolders } from './object-route.types.ts'
import type { StationCheck } from './station-check.types.ts'
import type { LotStateInput } from './store.types.ts'

/** The moment the check runs at: a station end (the ending station named) or the commit hook. */
export type FrozenEditMoment = { moment: 'end'; station: string } | { moment: 'commit' }

/** The call of `frozenEditRefusal`: the lot's records and folder, the verb that prints the lines, and the moment. */
export type FrozenEditParams = {
	input: LotStateInput
	lotFolder: string
	verb: string
	/** The declaration the caller's run already read: else read here. */
	declaration?: PackageDeclaration
} & FrozenEditMoment

/** What the lines of a failed read are made of: known before the lot's records are read. */
export type FrozenUnreadParams = {
	verb: string
	lot: string
	/** The words of the read that failed. */
	problem: string
} & ObjectFolders &
	FrozenEditMoment

/** A test-code file the refusal lists: the state its freeze had at the last end, or `changed` under another ledger. */
export type FrozenEditFile = { state: 'frozen' | 'open' | 'changed'; file: string }

/** How the ledger now stands to the one the last end read: the same, another, or an end that recorded no count. */
export type LedgerStanding = 'same' | 'other' | 'uncounted'

/** The answer of a check whose read failed. */
export type UnreadCheck = Extract<StationCheck, { kind: 'unread' }>

/** The last station end of the lot, as `readLastEnd` answers it. */
export type EndAnchor = Extract<LastEnd, { kind: 'end' }>

/** What the comparison with the last end works on: the call, its worktree and that end. */
export type FrozenComparison = FrozenEditParams & { worktree: string; last: EndAnchor }
