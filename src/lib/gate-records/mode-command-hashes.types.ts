/** The command hash a record of each mode must hold to answer for the package now (`readModeCommandHashes`). */
export type ModeCommandHashes = {
	fast: string
	full: string
	/** The commit hook's files, folded with the gate base when the hook runs `gate --hook` with a scoped step. */
	hook: string
	/** What `gate --hook` keys its `hook-gate` record with: the hook steps' command hash at the hook base. */
	hookGate: string
	/** The release list, its scoped steps against the empty tree. */
	release: string
	/** The release list covers `full`: only then does a release record stand in for a full one. */
	releaseCoversFull: boolean
	/**
	 * No hook list is declared: the tier's in a lot; else the caller's package.json, as the card and the plan read it
	 * before (not the tree's). Its record then proves the full suite (a declared list is the fast tier).
	 */
	hookProvesFull: boolean
}
