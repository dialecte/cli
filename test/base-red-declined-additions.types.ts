/** One whole fixture of a base run over what a lot adds to a declined file. */
export type DeclinedAdditionRow = {
	committed: Record<string, string>
	written: Record<string, string>
	/** The test-code files the test file depends on. */
	dependencies?: string[]
	expected: object
	/** Whether the verdict must hold no `cannotJudge`. */
	judged?: boolean
}
