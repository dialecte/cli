/** What `lotAnswer` takes: where it runs, the words after the verb, the time. */
export type LotAnswerParams = {
	cwd: string
	/** The words after the verb: `<id> <question> <answer>` and the options. */
	argv: string[]
	now?: Date
}
