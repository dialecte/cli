/** The private patterns of a run, compiled once (`privateMaskerOf`) and handed to every masking boundary. */
export type PrivateMasker = {
	/** One global regular expression per private pattern, always whatever the case. */
	readonly regexes: readonly RegExp[]
}
