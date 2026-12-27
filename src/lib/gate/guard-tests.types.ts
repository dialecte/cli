/** What a guard run starts vitest with: the guard files (from the package root) and where the JSON report goes. */
export type GuardVitestParams = {
	/** The package root vitest runs from. */
	root: string
	/** The guard files, from the root, with `/`. */
	files: readonly string[]
	/** The file vitest writes its JSON report to. */
	report: string
}

/** What vitest answered: its exit status (null when it did not exit by itself) and its output. */
export type GuardVitestRun = {
	status: number | null
	output: string
}

/** Starts vitest over the guard files. */
export type GuardVitest = (params: GuardVitestParams) => GuardVitestRun

/** What a guard run ends with: the exit code and the output, its `guard red:` lines last. */
export type GuardTestsRun = {
	exitCode: number
	output: string
}
