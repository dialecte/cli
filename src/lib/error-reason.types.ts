/** A parser's error whose message quotes what it read, and the words that tell it instead. */
export type QuotingError = {
	/** The error's `name`, so its library is not loaded to know it. */
	name: string
	message: RegExp
	text: string
}
