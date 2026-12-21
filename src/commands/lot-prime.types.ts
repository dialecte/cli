/** What `lotPrime` takes: where it runs, the words after the verb (`<id>` and `--json`), the seams. */
export type LotPrimeParams = {
	cwd: string
	argv: string[]
	env?: NodeJS.ProcessEnv
	now?: Date
}
