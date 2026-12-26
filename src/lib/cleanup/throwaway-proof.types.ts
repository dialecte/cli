import type { RemovalBy } from '../events/cards-log.types.ts'
import type { Keep } from './keep.types.ts'

/** What the throwaway proof is asked about one review-round throwaway of a lot. */
export type ThrowawayProofParameters = {
	/** The repository's main checkout (absolute): where `removableIgnored` reads copies and declarations. */
	main: string
	/** The throwaway worktree (absolute). */
	throwaway: string
	/** The branch it was made on, `<lot branch>-round-<n>`: its HEAD must still be there. */
	branch: string
	/** The lot folder holding `round-<n>/` and `round-<n>.deleted`. */
	lotFolder: string
	/** The round the throwaway holds. */
	round: number
	/**
	 * A hand-made throwaway of this lot (no round snapshot): its changed paths are kept only by the held commits, and
	 * its reason names the lot. Left out for a recorded round throwaway.
	 */
	handMadeOf?: string
	/**
	 * The refs or commits whose files count as kept elsewhere, in order: the lot's branch (when it exists), its landed
	 * tip, the base. One that does not resolve is skipped.
	 */
	holders: string[]
	/** The tips the lot's `landed.json` records: holders of its commits for the loss check. */
	landedTips: string[]
	/** The verb that asks: an unread read is kept with that verb's route. */
	by: RemovalBy
}

/** The proof's answer: the throwaway may go, or it is kept with the first reason that holds. */
export type ThrowawayProof = { goes: true } | ({ goes: false } & Keep)

/** A path's content as git would store it: its mode and blob id, or `absent` (no file, no index entry). */
export type BlobVersion = { mode: string; sha: string } | 'absent'

/** One path of the throwaway's status: untracked, or with its index differing from HEAD (staged). */
export type StatusEntry = { path: string; untracked: boolean; staged: boolean }

/** What `statusEntriesOf` has read so far: the entries, and whether the next field is a rename's original path. */
export type StatusRead = { entries: StatusEntry[]; originalNext: boolean }

/** One path of the throwaway. */
export type ThrowawayPath = { throwaway: string; path: string }

/** Where the versions of one path kept elsewhere are read: the snapshot, its deletions, the held commits. */
export type KeptVersionsParameters = ThrowawayPath & {
	/** The round's snapshot folder; none for a hand-made throwaway. */
	snapshot: string | undefined
	deleted: ReadonlySet<string>
	holders: readonly string[]
}
