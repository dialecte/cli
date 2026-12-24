/** What a `--json` run printed: the exit code, the parsed document and its faults against the status schema. */
export type StatusJsonRun = {
	exitCode: number
	json: unknown
	faults: string[]
}
