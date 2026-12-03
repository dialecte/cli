/** Where a lot verb runs: the lot's workplace, its repository's main checkout, anywhere but the workplace, anywhere, or where `--by` says. */
export type VerbPlace = 'workplace' | 'main' | 'outside' | 'anywhere' | 'signer'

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
