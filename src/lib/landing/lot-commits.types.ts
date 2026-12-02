/** One commit as `rev-list` reads it: its id, its tree and its parents. */
export type LotCommit = { id: string; tree: string; parents: string[] }
