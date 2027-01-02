/** What the caller asks for the brief it read in the hold: the whole next text, or the line of its refusal. */
export type BriefUpdate = { text: string } | { refuse: string }

export type WriteBriefParams = {
	lotFolder: string
	by: string
	reason: string
	now: Date
	/** The stored text the caller judged: a stored text that differs is refused. Left out by a caller that judges in `next`. */
	judged?: string
	/** Asked inside the hold with the stored text. */
	next: (params: { text: string }) => BriefUpdate
}

/**
 * The text written, or the refusal and who refused: the brief changed since it was judged, the caller's `next`, the
 * lock wait, or the transition that could not be written (`refused` is then its reason).
 */
export type WriteBriefOutcome =
	| { written: string }
	| { refused: string; by: 'changed' | 'update' | 'lock' | 'transition' }
