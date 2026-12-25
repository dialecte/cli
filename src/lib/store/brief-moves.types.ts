/** The types of a brief's path moves (`brief-moves.ts`). */

/** The committed paths each existing commit entry owns, by entry index (0-based), in committed order. */
export type EntryOwners = string[][]

/** The commit entries a move reads: each entry's literal paths, normalised. */
export type EntryPaths = { paths: string[] }[]

/** A path whose entry changes between two lists: its old and new entry (0-based), undefined for no entry. */
export type PathMove = { path: string; from: number | undefined; to: number | undefined }

/**
 * Why a move is refused (SCE-1 D3): refusal (1), a committed path filed under another entry than its owner; refusal
 * (2), an uncommitted path moved into or out of an entry owning committed work.
 */
export type MoveFault =
	| { kind: 'committed'; path: string; owner: number; to: number | undefined }
	| { kind: 'owned'; path: string; entry: number }
