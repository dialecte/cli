/**
 * Where a lot verb runs: the lot's workplace, its repository's main checkout, anywhere but the workplace, anywhere,
 * where `--by` says, or where `--by` says with a path move or an appended lot from the main checkout (`lot brief`,
 * which the verb itself judges: the words alone cannot tell a move from a text edit).
 */
export type VerbPlace = 'workplace' | 'main' | 'outside' | 'anywhere' | 'signer' | 'signerOrMain'

/** One verb form of `dialecte lot` and the place it runs from. */
export type VerbPlaceRow = {
	command: 'lot'
	verb: string
	/** The flag or decide state that selects this form of the verb. */
	form?: string
	place: VerbPlace
	/** The verb answers a wrong place itself, so the guard never refuses it. */
	checkedBy?: 'verb'
	/** The verb answers a wrong signer with its own route (`lot accept --by`, `lot snapshot --beyond-cap`). */
	signerRoute?: true
}

/** The words after `lot` as the verb reads them (the guard's own parse). */
export type VerbWords = {
	/** The words that are no option nor an option's value, with their place in the words after `lot`. */
	positionals: { index: number; word: string }[]
	/** The options written before any `--`, as written. */
	options: string[]
	/** The value of the last `--by`; undefined when there is none or it has no value. */
	by: string | undefined
}
