/** The cut a store lot records, as git has it. */
export type LotCut =
	/** No store lot (also an `identity.json` that does not parse). */
	| { kind: 'none' }
	/** The identity reads, its `base.commit` is no string. */
	| { kind: 'unrecorded' }
	/** Recorded, no commit object here. */
	| { kind: 'absent'; commit: string }
	/** A commit object. */
	| { kind: 'commit'; commit: string }
